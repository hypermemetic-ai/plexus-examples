/// Published labels, builds, and artifacts addressed by their typed keys.
#[plexus::activation]
pub mod archive {
    use crate::f12_children::project::Project;
    use plexus::Caller;

    pub struct LabelKey {
        pub name: String,
    }
    pub struct BuildKey {
        pub name: String,
        pub run: u32,
        pub stable: bool,
    }
    pub struct ArtifactKey {
        pub name: String,
        pub run: u32,
        pub stable: bool,
        pub lane: i16,
        pub tag: String,
    }

    pub struct LabelPage {
        pub items: Vec<LabelKey>,
        pub next: Option<String>,
    }
    pub struct BuildPage {
        pub items: Vec<BuildKey>,
        pub next: Option<String>,
    }
    pub struct ArtifactPage {
        pub items: Vec<ArtifactKey>,
        pub next: Option<String>,
    }

    pub enum ArchiveError {
        UnknownKey,
        InvalidCursor,
    }

    pub struct Archive {
        labels: Vec<LabelKey>,
        builds: Vec<BuildKey>,
        artifacts: Vec<ArtifactKey>,
    }

    impl Archive {
        #[child(list = "labels", search = "search_labels")]
        pub fn label(&self, name: String, caller: Option<&Caller>) -> Result<Project, ArchiveError> {
            let found = self.search_labels(Some(name), None, 1, caller)?.items;
            let key = found.into_iter().next().ok_or(ArchiveError::UnknownKey)?;
            Ok(Project { description: key.name })
        }

        pub fn labels(&self, after: Option<String>, limit: u32, caller: Option<&Caller>) -> Result<LabelPage, ArchiveError> {
            self.search_labels(None, after, limit, caller)
        }

        pub fn search_labels(&self, name: Option<String>, after: Option<String>, limit: u32, caller: Option<&Caller>) -> Result<LabelPage, ArchiveError> {
            let rows = self.labels.iter().filter(|k| visible(&k.name, caller) && matches(&name, &k.name));
            let (items, next) = page(rows, after, limit)?;
            Ok(LabelPage { items, next })
        }

        #[child(list = "builds", search = "search_builds")]
        pub fn build(&self, name: String, run: u32, stable: bool, caller: Option<&Caller>) -> Result<Project, ArchiveError> {
            let found = self.search_builds(Some(name), Some(run), Some(stable), None, 1, caller)?.items;
            let key = found.into_iter().next().ok_or(ArchiveError::UnknownKey)?;
            Ok(Project { description: format!("{}|{}|{}", key.name, key.run, key.stable) })
        }

        pub fn builds(&self, after: Option<String>, limit: u32, caller: Option<&Caller>) -> Result<BuildPage, ArchiveError> {
            self.search_builds(None, None, None, after, limit, caller)
        }

        pub fn search_builds(&self, name: Option<String>, run: Option<u32>, stable: Option<bool>, after: Option<String>, limit: u32, caller: Option<&Caller>) -> Result<BuildPage, ArchiveError> {
            let rows = self.builds.iter().filter(|k| visible(&k.name, caller) && matches(&name, &k.name)
                && matches(&run, &k.run) && matches(&stable, &k.stable));
            let (items, next) = page(rows, after, limit)?;
            Ok(BuildPage { items, next })
        }

        #[child(list = "artifacts", search = "search_artifacts")]
        pub fn artifact(&self, name: String, run: u32, stable: bool, lane: i16, tag: String, caller: Option<&Caller>) -> Result<Project, ArchiveError> {
            let found = self.search_artifacts(Some(name), Some(run), Some(stable), Some(lane), Some(tag), None, 1, caller)?.items;
            let key = found.into_iter().next().ok_or(ArchiveError::UnknownKey)?;
            Ok(Project { description: format!("{}|{}|{}|{}|{}", key.name, key.run, key.stable, key.lane, key.tag) })
        }

        pub fn artifacts(&self, after: Option<String>, limit: u32, caller: Option<&Caller>) -> Result<ArtifactPage, ArchiveError> {
            self.search_artifacts(None, None, None, None, None, after, limit, caller)
        }

        pub fn search_artifacts(
            &self, name: Option<String>, run: Option<u32>, stable: Option<bool>, lane: Option<i16>,
            tag: Option<String>, after: Option<String>, limit: u32, caller: Option<&Caller>,
        ) -> Result<ArtifactPage, ArchiveError> {
            let rows = self.artifacts.iter().filter(|k| visible(&k.name, caller) && matches(&name, &k.name)
                && matches(&run, &k.run) && matches(&stable, &k.stable) && matches(&lane, &k.lane) && matches(&tag, &k.tag));
            let (items, next) = page(rows, after, limit)?;
            Ok(ArtifactPage { items, next })
        }
    }

    impl Default for Archive {
        fn default() -> Self {
            let mut archive = Self { labels: vec![], builds: vec![], artifacts: vec![] };
            for name in ["a,b=c]d.e%2C", "plain", "private"] {
                archive.labels.push(LabelKey { name: name.into() });
                for run in [7, 8] {
                    for stable in [false, true] {
                        archive.builds.push(BuildKey { name: name.into(), run, stable });
                        for lane in [-2, 3] {
                            for tag in ["main", "release"] {
                                archive.artifacts.push(ArtifactKey { name: name.into(), run, stable, lane, tag: tag.into() });
                            }
                        }
                    }
                }
            }
            archive
        }
    }

    fn visible(name: &str, caller: Option<&Caller>) -> bool {
        name != "private" || caller.is_some_and(|c| c.principal() == "ada")
    }

    fn matches<T: PartialEq>(filter: &Option<T>, key: &T) -> bool {
        filter.as_ref().is_none_or(|f| f == key)
    }

    fn page<'a, K: Clone + 'a>(
        rows: impl Iterator<Item = &'a K>, after: Option<String>, limit: u32,
    ) -> Result<(Vec<K>, Option<String>), ArchiveError> {
        let start = after.as_deref().unwrap_or("0").parse::<usize>().map_err(|_| ArchiveError::InvalidCursor)?;
        let mut rows = rows.skip(start);
        let items: Vec<_> = rows.by_ref().take(limit.clamp(1, 50) as usize).cloned().collect();
        let next = rows.next().map(|_| (start + items.len()).to_string());
        Ok((items, next))
    }
}
