//! Serve public projects over stdio. Signed-in readers can also see their own.
use showcase::f12_children::{project::Project, tickets::Tickets};

fn main() -> std::io::Result<()> {
    let projects = [
        ("public", "laptop", "a public laptop"),
        ("public", "phone", "a public phone"),
        ("ada", "laptop", "Ada's laptop"),
    ].into_iter().map(|(user, name, description)| {
        ((user.into(), name.into()), Project { description: description.into() })
    }).collect();
    plexus::main(Tickets::new(projects)?)
}
