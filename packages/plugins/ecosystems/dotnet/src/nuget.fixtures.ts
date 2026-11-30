const base = 'https://api.nuget.org/v3-flatcontainer/serilog';

export const nuspecUrl = (version: string) => `${base}/${version}/serilog.nuspec`;
export const nupkgUrl = (version: string) => `${base}/${version}/serilog.${version}.nupkg`;

/** `GET .../serilog/<version>/serilog.nuspec`, recorded 2026-11-30 and trimmed to the elements read. */
export const serilogNuspecs: Record<'4.0.0' | '4.1.0', string> = {
  '4.0.0': `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://schemas.microsoft.com/packaging/2013/05/nuspec.xsd">
  <metadata>
    <id>Serilog</id>
    <version>4.0.0</version>
    <repository type="git" url="https://github.com/serilog/serilog.git" commit="573a62874260d7a1708f620076b5469f69bc79b3" />
    <dependencies>
      <group targetFramework=".NETStandard2.0">
        <dependency id="System.Diagnostics.DiagnosticSource" version="8.0.1" exclude="Build,Analyzers" />
        <dependency id="System.Threading.Channels" version="8.0.0" exclude="Build,Analyzers" />
      </group>
    </dependencies>
  </metadata>
</package>`,
  '4.1.0': `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://schemas.microsoft.com/packaging/2013/05/nuspec.xsd">
  <metadata>
    <id>Serilog</id>
    <version>4.1.0</version>
    <repository type="git" url="https://github.com/serilog/serilog" commit="ebc3458a4d4c39d4e193a08573de1cb1c2c84441" />
    <dependencies>
      <group targetFramework=".NETStandard2.0">
        <dependency id="System.Diagnostics.DiagnosticSource" version="8.0.1" exclude="Build,Analyzers" />
        <dependency id="System.Threading.Channels" version="8.0.0" exclude="Build,Analyzers" />
      </group>
    </dependencies>
  </metadata>
</package>`,
};
