/// The supplier interface used in the four ways to hold a child.
#[plexus::activation(describe)]
pub mod glazes {
    pub struct Glazes;

    impl Glazes {
        pub fn recipes(&self) -> Vec<String> {
            vec![]
        }
    }
}
