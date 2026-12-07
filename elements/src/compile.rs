use std::{
    collections::{BTreeMap, BTreeSet},
    fmt::Write,
    path::Path,
    sync::LazyLock,
};

use oxc_allocator::Allocator;
use oxc_ast::{AstKind, ast::*};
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

fn imports(import: &ImportDeclaration, output: &mut String) -> Result<(), OxcDiagnostic> {
    let name = import.source.value.as_str();
    let package = RUNTIME.get(name).ok_or_else(|| {
        OxcDiagnostic::error(format!("no shared runtime entry for {name}"))
            .with_label(import.source.span)
    })?;
    if import.with_clause.is_some() || import.phase.is_some() {
        return Err(OxcDiagnostic::error("expected a plain static import").with_label(import.span));
    }
    if import.import_kind.is_type() {
        return Ok(());
    }
    let mut bindings = Vec::new();
    for spec in import.specifiers.iter().flatten() {
        use ImportDeclarationSpecifier::*;
        let binding = match spec {
            ImportSpecifier(s) if s.import_kind.is_type() => continue,
            ImportSpecifier(s) => {
                let member = s.imported.name();
                if !package.members.contains(member.as_str()) {
                    return Err(OxcDiagnostic::error(format!(
                        "{name} has no runtime export {member}"
                    ))
                    .with_label(s.imported.span()));
                }
                format!("{}_{} as {}", package.namespace, member, s.local.name)
            }
            ImportNamespaceSpecifier(s) => format!("{} as {}", package.namespace, s.local.name),
            ImportDefaultSpecifier(s) => {
                return Err(
                    OxcDiagnostic::error(format!("{name} has no default export"))
                        .with_label(s.span),
                );
            }
        };
        bindings.push(binding);
    }
    writeln!(
        output,
        "import {{ {} }} from \"layers/runtime\";",
        bindings.join(", ")
    )
    .unwrap();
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
    let checked = SemanticBuilder::new()
        .with_check_syntax_error(true)
        .build(&program);
    check(checked.errors)?;
    for method in crate::declaration::literals(&program)? {
        if !methods.contains(method.value.as_str()) {
            return Err(
                OxcDiagnostic::error(format!("unknown method {}", method.value))
                    .with_label(method.span),
            );
        }
    }

    let mut module = String::new();
    for node in checked.semantic.nodes().iter() {
        let kind = node.kind();
        match kind {
            AstKind::ImportDeclaration(i) => {
                imports(i, &mut module)?;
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
    // Keep our real ESM bindings, including value imports that are used only as types.
    for statement in &program.body {
        if let Statement::ImportDeclaration(i) = statement
            && !RUNTIME.contains_key(i.source.value.as_str())
        {
            return Err(
                OxcDiagnostic::error("transform needs an external helper").with_label(i.span)
            );
        }
    }
    program
        .body
        .retain(|s| !matches!(s, Statement::ImportDeclaration(_)));
    module.push_str(&Codegen::new().build(&program).code);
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
        ElementsError::Invalid(format!("{name}:{line}:{column}: {error}"))
    })
}

#[cfg(test)]
mod tests;
