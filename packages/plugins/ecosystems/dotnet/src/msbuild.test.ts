import { describe, expect, it } from 'vitest';
import { msbuildUpdates } from './msbuild.ts';

const props = (serilog: string, xunit: string) => `<Project>
  <PropertyGroup>
    <ManagePackageVersionsCentrally>true</ManagePackageVersionsCentrally>
    <SerilogVersion>${serilog}</SerilogVersion>
  </PropertyGroup>
  <ItemGroup>
    <PackageVersion Include="Serilog" Version="$(SerilogVersion)" />
    <PackageVersion Include="Serilog.Sinks.Console"
                    Version="$(SerilogVersion)" />
    <PackageVersion Include="xunit" Version="[${xunit}]" />
    <PackageVersion Include="Unknown" Version="$(ElsewhereVersion)" />
  </ItemGroup>
</Project>
`;
const read = (base: string, head: string) =>
  msbuildUpdates({ path: 'Directory.Packages.props', added: [], removed: [], base, head }).map(
    ({ name, from, to }) => [name, from, to],
  );

describe('msbuildUpdates', () => {
  it('resolves $(Prop) versions from the properties of the whole file', () => {
    expect(read(props('4.0.0', '2.9.0'), props('4.1.0', '2.9.2'))).toEqual([
      ['Serilog', '4.0.0', '4.1.0'],
      ['Serilog.Sinks.Console', '4.0.0', '4.1.0'],
      ['xunit', '2.9.0', '2.9.2'],
    ]);
  });

  it('reads literal versions in the changed lines without the whole files', () => {
    const file = {
      path: 'App.csproj',
      removed: ['<PackageReference Include="Serilog" Version="4.0.0" />'],
      added: ['<PackageReference Include="Serilog" Version="4.1.0" />'],
    };
    expect(msbuildUpdates(file).map(({ name, from, to }) => [name, from, to])).toEqual([
      ['Serilog', '4.0.0', '4.1.0'],
    ]);
  });
});
