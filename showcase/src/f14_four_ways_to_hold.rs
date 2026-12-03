/// The four ways an activation holds another, by what is known when the
/// parent is compiled.
#[plexus::activation(describe)]
pub mod studio {
    use plexus::Activation;

    /// An activation written in this crate.
    pub struct Kiln;

    /// An interface: any activation with these methods fits.
    pub trait Glazes {
        fn recipes(&self) -> Vec<String>;
    }

    pub enum NotFound {
        NoSuch(String),
    }

    pub struct ShelfKey {
        pub number: u32,
    }

    pub struct ShelfPage {
        pub items: Vec<ShelfKey>,
        pub next: Option<String>,
    }

    pub struct NameKey {
        pub name: String,
    }

    pub struct NamesPage {
        pub items: Vec<NameKey>,
        pub next: Option<String>,
    }

    pub struct Studio {
        kiln: Kiln,
    }

    impl Studio {
        /// 1. Known, and always there. The compiler checks every call.
        #[child]
        pub fn kiln(&self) -> &Kiln {
            &self.kiln
        }

        /// 2. Known, one per key. Which keys exist is asked while running.
        #[child(list = "shelves")]
        pub fn shelf(&self, number: u32) -> Result<Kiln, NotFound> {
            if number < 4 { Ok(Kiln) } else { Err(NotFound::NoSuch(number.to_string())) }
        }

        /// 3. The interface is known; which activation fills it is not. It
        /// may be here or on another machine. Checked once, when it is
        /// connected, by its hash.
        #[child(list = "suppliers")]
        pub fn supplier(&self, name: &str) -> Result<Box<dyn Glazes>, NotFound> {
            Err(NotFound::NoSuch(name.to_owned()))
        }

        /// 4. Nothing is known. Its IR is read while running, and it is
        /// called by name, with JSON.
        #[child(list = "plugins")]
        pub fn plugin(&self, name: &str) -> Result<Box<dyn Activation>, NotFound> {
            Err(NotFound::NoSuch(name.to_owned()))
        }

        pub fn shelves(&self, after: Option<String>, limit: u32) -> Result<ShelfPage, NotFound> {
            let start = match after {
                Some(cursor) => cursor.parse::<u32>().map_err(|_| NotFound::NoSuch(cursor))?,
                None => 0,
            };
            let end = start.saturating_add(limit.clamp(1, 4)).min(4);
            let items = (start..end).map(|number| ShelfKey { number }).collect();
            Ok(ShelfPage { items, next: (end < 4).then(|| end.to_string()) })
        }
        pub fn suppliers(&self, after: Option<String>, limit: u32) -> NamesPage {
            let _ = (after, limit);
            NamesPage { items: vec![], next: None }
        }
        pub fn plugins(&self, after: Option<String>, limit: u32) -> NamesPage {
            self.suppliers(after, limit)
        }
    }
}
