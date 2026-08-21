use shadowstudio_ports::JournalStore;

pub struct JournalOwnerBoundary;

pub fn requires_journal_store_port<T: JournalStore>() {}
