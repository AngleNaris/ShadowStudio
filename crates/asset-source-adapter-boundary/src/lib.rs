use shadowstudio_ports::AssetSourcePort;

pub struct AssetSourceAdapterBoundary;

pub fn requires_asset_source_port<T: AssetSourcePort>() {}
