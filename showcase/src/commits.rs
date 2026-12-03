/// The unkeyed child of the tickets example.
#[plexus::activation]
pub mod commits {
    pub struct Commits;

    impl Commits {
        pub fn latest(&self) -> String {
            "initial".into()
        }
    }
}
