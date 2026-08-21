use shadowstudio_ports::AssetOrganizationAgent;

pub struct AgentRuntimeAdapterBoundary;

pub fn requires_asset_organization_agent<T: AssetOrganizationAgent>() {}
