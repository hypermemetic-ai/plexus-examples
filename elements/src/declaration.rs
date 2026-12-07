use oxc_allocator::Allocator;
use oxc_ast::ast::{
    ArrayExpressionElement, BindingPatternKind, Declaration, Expression, Program, Statement,
    StringLiteral, VariableDeclarationKind,
};
use oxc_diagnostics::OxcDiagnostic;
use oxc_parser::Parser;
use oxc_span::{GetSpan, SourceType, Span};

use crate::elements::ElementsError;

/// Read only a top-level exported constant. Element code executes in the browser.
pub(crate) fn uses(source: &str) -> Result<Vec<String>, ElementsError> {
    let arena = Allocator::default();
    let parsed = Parser::new(&arena, source, SourceType::mjs()).parse();
    if let Some(error) = parsed.errors.first() {
        return Err(ElementsError::Invalid(error.to_string()));
    }
    literals(&parsed.program)
        .map(|items| items.iter().map(|s| s.value.to_string()).collect())
        .map_err(|e| ElementsError::Invalid(e.to_string()))
}

pub(crate) fn literals<'a>(
    program: &'a Program,
) -> Result<Vec<&'a StringLiteral<'a>>, OxcDiagnostic> {
    for statement in &program.body {
        let Statement::ExportNamedDeclaration(export) = statement else {
            continue;
        };
        let Some(Declaration::VariableDeclaration(vars)) = &export.declaration else {
            continue;
        };
        for var in &vars.declarations {
            if let BindingPatternKind::BindingIdentifier(id) = &var.id.kind
                && id.name == "uses"
                && vars.kind == VariableDeclarationKind::Const
            {
                let Some(Expression::ArrayExpression(array)) =
                    var.init.as_ref().map(Expression::get_inner_expression)
                else {
                    return Err(
                        OxcDiagnostic::error("expected a literal uses array").with_label(var.span)
                    );
                };
                return array
                    .elements
                    .iter()
                    .map(|item| match item {
                        ArrayExpressionElement::StringLiteral(s) => Ok(s.as_ref()),
                        _ => Err(OxcDiagnostic::error("uses requires string literals")
                            .with_label(item.span())),
                    })
                    .collect();
            }
        }
    }
    Err(OxcDiagnostic::error("expected export const uses = [...]").with_label(Span::default()))
}
