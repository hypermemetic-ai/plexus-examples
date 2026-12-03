/// A project selected by its owner and name.
#[plexus::activation]
pub mod project {
    #[derive(Clone)]
    pub struct Project {
        pub description: String,
    }

    impl Project {
        pub fn read(&self) -> String {
            self.description.clone()
        }
    }
}
