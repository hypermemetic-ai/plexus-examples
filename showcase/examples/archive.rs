//! Serve the archive's one-, three-, and five-key children over stdio.
fn main() -> std::io::Result<()> {
    plexus::main(showcase::archive::archive::Archive::default())
}
