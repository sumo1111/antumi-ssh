# Antumi SSH

SSH access plugin for the [Antumi](https://github.com/flyhero/antumi) multi-agent workbench. It provides an interactive terminal and SSH file-transfer features through Antumi's plugin SDK.

## Compatibility

`antumi-host.patch` adds the SSH APIs this plugin requires to Antumi. It applies to Antumi commit `7d9ce0c1f0b063e7805e7675f432efdffd694978`; check out that revision before applying the patch.

## Build

Place the Antumi host and plugin repositories next to each other. The plugin resolves `@antumi/plugin-sdk` from `../antumi-host/packages/plugin-sdk`.

```powershell
git clone https://github.com/flyhero/antumi.git antumi-host
git -C antumi-host checkout 7d9ce0c1f0b063e7805e7675f432efdffd694978
git clone https://github.com/sumo1111/antumi-ssh.git
git -C antumi-host apply ..\antumi-ssh\antumi-host.patch
cd antumi-host
pnpm install
pnpm --filter @antumi/plugin-sdk build
cd ..\antumi-ssh
npm ci
npm run build
```

The built plugin is in `dist/`. Launch it with `Antumi-SSH.cmd` on Windows.

## License

Licensed under AGPL-3.0-only. See [LICENSE](LICENSE).
