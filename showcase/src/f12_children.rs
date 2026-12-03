/// A project per (user, name), with paged discovery for its readers.
#[plexus::activation]
pub mod tickets {
    use super::commits::Commits;
    use super::project::Project;
    use plexus::Caller;
    use std::collections::BTreeMap;

    pub struct ProjectKey {
        pub user: String,
        pub name: String,
    }

    pub struct ProjectPage {
        pub items: Vec<ProjectKey>,
        pub next: Option<String>,
    }

    pub enum NotFound {
        NoSuchProject(String),
    }

    pub enum PageError {
        InvalidCursor,
    }

    pub struct Tickets {
        commits: Commits,
        entries: Vec<(ProjectKey, Project)>,
    }

    impl Tickets {
        pub fn new(projects: BTreeMap<(String, String), Project>) -> std::io::Result<Self> {
            if projects.keys().any(|(user, name)| !plexus::ContextKeys::valid_value(user) || !plexus::ContextKeys::valid_value(name)) {
                return Err(std::io::Error::new(std::io::ErrorKind::InvalidInput, "a project key cannot be addressed"));
            }
            let entries = projects.into_iter()
                .map(|((user, name), project)| (ProjectKey { user, name }, project))
                .collect();
            Ok(Self { commits: Commits, entries })
        }

        /// Always there: `tickets.commits.*`.
        #[child]
        pub fn commits(&self) -> &Commits {
            &self.commits
        }

        /// The reader's own projects and those under the public owner.
        #[child(list = "projects", search = "search_projects")]
        pub fn project(&self, user: &str, name: &str, caller: Option<&Caller>) -> Result<Project, NotFound> {
            if visible(user, caller)
                && let Ok(index) = self.entries.binary_search_by(|(key, _)| {
                    (key.user.as_str(), key.name.as_str()).cmp(&(user, name))
                })
            {
                return Ok(self.entries[index].1.clone());
            }
            Err(NotFound::NoSuchProject(format!("{user}/{name}")))
        }

        /// Up to 50 visible projects in key order.
        pub fn projects(&self, after: Option<String>, limit: u32, caller: Option<&Caller>) -> Result<ProjectPage, PageError> {
            self.search_projects(None, None, after, limit, caller)
        }

        /// Apply each supplied key before taking the page.
        pub fn search_projects(&self, user: Option<String>, name: Option<String>, after: Option<String>, limit: u32, caller: Option<&Caller>) -> Result<ProjectPage, PageError> {
            let start = after.as_deref().unwrap_or("0").parse::<usize>().map_err(|_| PageError::InvalidCursor)?;
            let mut matches = self.entries.iter().enumerate().skip(start).filter(|(_, (key, _))| {
                visible(&key.user, caller)
                    && user.as_ref().is_none_or(|u| u == &key.user)
                    && name.as_ref().is_none_or(|n| n == &key.name)
            });
            let items = matches.by_ref().take(limit.clamp(1, 50) as usize)
                .map(|(_, (key, _))| key.clone()).collect();
            let next = matches.next().map(|(index, _)| index.to_string());
            Ok(ProjectPage { items, next })
        }
    }

    fn visible(user: &str, caller: Option<&Caller>) -> bool {
        user == "public" || caller.is_some_and(|c| user == c.principal())
    }
}

#[path = "commits.rs"]
mod commits_fixture;
#[path = "project.rs"]
mod project_fixture;
pub use commits_fixture::commits;
pub use project_fixture::project;
