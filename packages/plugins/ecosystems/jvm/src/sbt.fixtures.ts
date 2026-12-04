/** build.sbt of circe/circe at a0b1292fd06de33acab2c62934ec18621fe51d72, excerpts. */
export const circeBuild = `ThisBuild / libraryDependencySchemes +=
  "org.scala-native" %% "test-interface_native0.5" % VersionScheme.Always

val opticsVersion = "0.15.0"

val catsVersion = "2.13.0"
val jawnVersion = "1.8.0"

lazy val docs = project
  .settings(
    libraryDependencies ++= Seq(
      "io.circe" %% "circe-generic-extras" % "0.14.3",
      "io.circe" %% "circe-optics" % opticsVersion
    ),
    addCompilerPlugin(("org.scalamacros" % "paradise" % paradiseVersion).cross(CrossVersion.patch))
  )

lazy val core = circeCrossModule("core")
  .settings(
    libraryDependencies += "org.typelevel" %%% "cats-core" % catsVersion,
    libraryDependencies ++= Seq(
      "org.typelevel" %% "jawn-parser" % jawnVersion % Test
    )
  )
`;

/** project/plugins.sbt of circe/circe at the same commit, two lines. */
export const circePlugins = `addSbtPlugin("org.scala-js" % "sbt-scalajs" % "1.22.0")
addSbtPlugin("com.github.sbt" % "sbt-jmh" % "0.4.9")
`;
