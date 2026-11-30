import { describe, expect, it } from 'vitest';
import { pomUpdates } from './pom-updates.ts';

const pom = (slf4j: string, surefire: string) => `<?xml version="1.0" encoding="UTF-8"?>
<project>
  <modelVersion>4.0.0</modelVersion>
  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>3.4.0</version>
  </parent>
  <groupId>com.example</groupId>
  <artifactId>app</artifactId>
  <version>${slf4j === '2.0.16' ? '1.0.0' : '1.0.1'}</version>
  <properties>
    <slf4j.version>${slf4j}</slf4j.version>
  </properties>
  <dependencies>
    <dependency>
      <groupId>org.slf4j</groupId>
      <artifactId>slf4j-api</artifactId>
      <exclusions>
        <exclusion>
          <groupId>org.example</groupId>
          <artifactId>excluded</artifactId>
        </exclusion>
      </exclusions>
      <version>\${slf4j.version}</version>
    </dependency>
    <dependency>
      <groupId>com.example</groupId>
      <artifactId>sibling</artifactId>
      <version>\${project.version}</version>
    </dependency>
  </dependencies>
  <build>
    <plugins>
      <plugin>
        <artifactId>maven-surefire-plugin</artifactId>
        <version>${surefire}</version>
      </plugin>
    </plugins>
  </build>
</project>
`;

describe('pomUpdates with whole files', () => {
  it('resolves property versions, skipping the project version and unknown properties', () => {
    const file = {
      path: 'pom.xml',
      added: [],
      removed: [],
      base: pom('2.0.16', '3.5.1'),
      head: pom('2.0.17', '3.5.2'),
    };
    expect(pomUpdates(file).map(({ name, from, to }) => [name, from, to])).toEqual([
      ['org.slf4j:slf4j-api', '2.0.16', '2.0.17'],
      ['org.apache.maven.plugins:maven-surefire-plugin', '3.5.1', '3.5.2'],
    ]);
  });
});
