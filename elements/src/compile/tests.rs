use super::*;

fn build(source: &str) -> Result<String, ElementsError> {
    compile("note", source, &BTreeSet::from(["kiln.heat".into()]))
}

#[test]
fn types_erase_and_bindings_link_to_one_runtime() {
    let source = r#"import type { ArbitraryType } from 'effect';
        import { type Something, Schema as S } from 'effect';
        import * as Html from '@effect/ui/html';
        type Item = string;
        export const uses: string[] = ['kiln.heat'] as const;
        export const example = (name: Item) => [S, Html, name] satisfies unknown[];
    "#;
    let module = build(source).unwrap();
    assert!(module.contains("EffectPackage_Schema as S"));
    assert!(module.contains("HtmlPackage as Html"));
    assert!(!module.contains("Item") && !module.contains("Something"));
    assert_eq!(crate::declaration::uses(&module).unwrap(), ["kiln.heat"]);
    assert_eq!(module, build(source).unwrap());
    let script = build(&format!("#!/usr/bin/env js\n{source}")).unwrap();
    assert_eq!(crate::declaration::uses(&script).unwrap(), ["kiln.heat"]);
    assert_ne!(module, build(&format!("{source} ")).unwrap());
}

#[test]
fn refuses_at_the_source() {
    let invalid = [
        ("import 'other';", "other"),
        ("import type { T } from 'other';", "other"),
        ("export * from 'other';", "other"),
        ("const f = () => import('other');", "other"),
        ("const f = require('other');", "other"),
        ("import { Absent } from 'effect';", "Absent"),
        ("import Effect from 'effect';", "default export"),
        ("const xs = [];", "expected export const uses"),
    ];
    for (line, message) in invalid {
        let src = if line == "const xs = [];" {
            line.to_owned()
        } else {
            format!("export const uses = [];\n{line}")
        };
        let Err(ElementsError::Invalid(error)) = build(&src) else {
            panic!("{src}")
        };
        assert!(error.contains(message), "{error}");
        assert!(
            error.starts_with(if line == src { "note:1:" } else { "note:2:" }),
            "{error}"
        );
    }
    for declaration in ["[...other]", "[method]", "[,]", "makeUses()"] {
        assert!(build(&format!("export const uses = {declaration}")).is_err());
    }
    let Err(ElementsError::UnknownMethod(error)) =
        build("// α\r\nexport const uses = ['kiln.haet'];")
    else {
        panic!()
    };
    assert_eq!(error, "note:2:22: unknown method kiln.haet");
}
