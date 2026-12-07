use std::{
    collections::{BTreeMap, BTreeSet},
    fmt::Write,
    path::Path,
    sync::LazyLock,
};

use oxc_allocator::Allocator;
use oxc_ast::{AstBuilder, AstKind, ast::*};
use oxc_codegen::Codegen;
use oxc_diagnostics::OxcDiagnostic;
use oxc_parser::Parser;
use oxc_semantic::SemanticBuilder;
use oxc_span::{GetSpan, SourceType, Span};
use oxc_transformer::{TransformOptions, Transformer};
use sha2::{Digest, Sha256};

use crate::elements::ElementsError;

#[derive(serde::Deserialize)]
struct Package {
    namespace: String,
    members: BTreeSet<String>,
}

static RUNTIME: LazyLock<BTreeMap<String, Package>> =
    LazyLock::new(|| serde_json::from_str(include_str!("../runtime.json")).unwrap());

fn link<'a>(ast: AstBuilder<'a>, import: &mut ImportDeclaration<'a>) -> Result<(), OxcDiagnostic> {
    let name = import.source.value.as_str();
    let package = RUNTIME.get(name).ok_or_else(|| {
        OxcDiagnostic::error(format!("no shared runtime entry for {name}"))
            .with_label(import.source.span)
    })?;
    if import.with_clause.is_some() || import.phase.is_some() {
        return Err(OxcDiagnostic::error("expected a plain static import").with_label(import.span));
    }
    if !import.import_kind.is_type() {
        for spec in import.specifiers.iter_mut().flatten() {
            use ImportDeclarationSpecifier::*;
            match spec {
                ImportSpecifier(s) if s.import_kind.is_type() => {}
                ImportSpecifier(s) => {
                    let member = s.imported.name();
                    if !package.members.contains(member.as_str()) {
                        return Err(OxcDiagnostic::error(format!(
                            "{name} has no runtime export {member}"
                        ))
                        .with_label(s.imported.span()));
                    }
                    let alias =
                        ast.atom_from_strs_array([&package.namespace, "_", member.as_str()]);
                    s.imported = ast.module_export_name_identifier_name(s.imported.span(), alias);
                }
                ImportNamespaceSpecifier(s) => {
                    let namespace = ast
                        .module_export_name_identifier_name(s.span, ast.atom(&package.namespace));
                    let local = ast.binding_identifier(s.local.span, s.local.name);
                    *spec = ast.import_declaration_specifier_import_specifier(
                        s.span,
                        namespace,
                        local,
                        ImportOrExportKind::Value,
                    );
                }
                ImportDefaultSpecifier(s) => {
                    return Err(
                        OxcDiagnostic::error(format!("{name} has no default export"))
                            .with_label(s.span),
                    );
                }
            }
        }
    }
    import.source = ast.string_literal(import.source.span, "layers/runtime", None);
    Ok(())
}

fn check(errors: Vec<OxcDiagnostic>) -> Result<(), OxcDiagnostic> {
    errors.into_iter().next().map_or(Ok(()), Err)
}

fn emit(source: &str, methods: &BTreeSet<String>) -> Result<String, OxcDiagnostic> {
    let arena = Allocator::default();
    let parsed = Parser::new(&arena, source, SourceType::ts()).parse();
    check(parsed.errors)?;
    let mut program = parsed.program;
    for statement in &mut program.body {
        if let Statement::ImportDeclaration(import) = statement {
            link(AstBuilder::new(&arena), import)?;
        }
    }
    let checked = SemanticBuilder::new()
        .with_check_syntax_error(true)
        .build(&program);
    check(checked.errors)?;
    for method in crate::declaration::literals(&program)? {
        if !methods.contains(method.value.as_str()) {
            return Err(
                OxcDiagnostic::error(format!("unknown method {}", method.value))
                    .with_error_code("elements", "unknown-method")
                    .with_label(method.span),
            );
        }
    }

    for node in checked.semantic.nodes().iter() {
        let kind = node.kind();
        match kind {
            AstKind::ImportDeclaration(i)
                if !matches!(
                    checked.semantic.nodes().parent_kind(node.id()),
                    Some(AstKind::Program(_))
                ) =>
            {
                return Err(unsupported(i.span, source));
            }
            AstKind::CallExpression(call) if call.callee.is_specific_id("require") => {
                return Err(unsupported(call.span, source));
            }
            AstKind::ImportExpression(_)
            | AstKind::TSImportType(_)
            | AstKind::TSImportEqualsDeclaration(_)
            | AstKind::ExportAllDeclaration(_)
            | AstKind::TSExportAssignment(_)
            | AstKind::Decorator(_) => {
                return Err(unsupported(kind.span(), source));
            }
            AstKind::ExportNamedDeclaration(e) if e.source.is_some() => {
                return Err(unsupported(e.span, source));
            }
            _ => {}
        }
    }
    let mut options = TransformOptions::default();
    options.typescript.only_remove_type_imports = true;
    let result = Transformer::new(&arena, Path::new("element.ts"), &options)
        .build_with_scoping(checked.semantic.into_scoping(), &mut program);
    check(result.errors)?;
    // Refuse any additional dependency introduced by a transform.
    for statement in &program.body {
        if let Statement::ImportDeclaration(i) = statement
            && i.source.value != "layers/runtime"
        {
            return Err(
                OxcDiagnostic::error("transform needs an external helper").with_label(i.span)
            );
        }
    }
    let mut module = Codegen::new().build(&program).code;
    // The module hash must identify the exact source, even after erasing a type or comment.
    writeln!(module, "\n// source-sha256: {:x}", Sha256::digest(source)).unwrap();
    Ok(module)
}

fn unsupported(span: Span, source: &str) -> OxcDiagnostic {
    OxcDiagnostic::error(format!(
        "unsupported module syntax: {}",
        span.source_text(source)
    ))
    .with_label(span)
}

pub(crate) fn compile(
    name: &str,
    source: &str,
    methods: &BTreeSet<String>,
) -> Result<String, ElementsError> {
    emit(source, methods).map_err(|error| {
        let label = error.labels.as_ref().and_then(|labels| {
            labels
                .iter()
                .find(|label| label.primary())
                .or(labels.first())
        });
        let offset = label.map_or(0, |label| label.offset());
        let before = source[..offset].replace("\r\n", "\n");
        let lines = before.split(['\n', '\r', '\u{2028}', '\u{2029}']);
        let line = lines.clone().count();
        let column = 1 + lines.last().unwrap_or("").chars().count();
        let message = format!("{name}:{line}:{column}: {error}");
        if error.code.number.as_deref() == Some("unknown-method") {
            ElementsError::UnknownMethod(message)
        } else {
            ElementsError::Invalid(message)
        }
    })
}

#[cfg(test)]
mod tests;
