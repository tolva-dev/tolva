const central = 'https://repo1.maven.org/maven2/org/slf4j/slf4j-api';

export const centralUrl = (version: string, extension: 'pom' | 'jar') =>
  `${central}/${version}/slf4j-api-${version}.${extension}`;

/** `GET .../org/slf4j/slf4j-api/<version>/slf4j-api-<version>.pom`, recorded 2026-11-30 and trimmed to its head. */
export const slf4jPom = (version: '2.0.16' | '2.0.17') => `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0">

  <modelVersion>4.0.0</modelVersion>

  <parent>
    <groupId>org.slf4j</groupId>
    <artifactId>slf4j-parent</artifactId>
    <version>${version}</version>
    <relativePath>../parent/pom.xml</relativePath>
  </parent>

  <artifactId>slf4j-api</artifactId>

  <packaging>jar</packaging>
  <name>SLF4J API Module</name>
</project>
`;
