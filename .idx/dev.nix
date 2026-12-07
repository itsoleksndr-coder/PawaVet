{ pkgs, ... }: {
  channel = "stable-24.11";
  packages = [ pkgs.nodejs_22 pkgs.git ];
  idx.workspace.onCreate = {
    install-dependencies = "npm ci";
  };
  idx.previews = {
    enable = true;
    previews = {
      web = {
        command = [ "npm" "run" "dev" ];
        manager = "web";
        env = { NODE_ENV = "development"; };
      };
    };
  };
}
