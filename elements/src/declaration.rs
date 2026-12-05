use oxc_allocator::Allocator;
use oxc_ast::ast::{
    ArrayExpressionElement, BindingPatternKind, Declaration, Expression, Statement,
    VariableDeclarationKind,
};
use oxc_parser::Parser;
use oxc_span::SourceType;

use crate::elements::ElementsError;

/// Read only a top-level exported constant. Element code executes in the browser.
pub(crate) fn uses(source: &str) -> Result<Vec<String>, ElementsError> {
    let arena = Allocator::default();
    let parsed = Parser::new(&arena, source, SourceType::mjs()).parse();
    if let Some(error) = parsed.errors.first() {
        return Err(ElementsError::Invalid(error.to_string()));
    }
    for statement in &parsed.program.body {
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
                && let Some(Expression::ArrayExpression(array)) = &var.init
            {
                return array
                    .elements
                    .iter()
                    .map(|item| match item {
                        ArrayExpressionElement::StringLiteral(s) => Ok(s.value.to_string()),
                        _ => Err(ElementsError::Invalid(
                            "uses requires string literals".into(),
                        )),
                    })
                    .collect();
            }
        }
    }
    Err(ElementsError::Invalid(
        "expected export const uses = [...]".into(),
    ))
}
