/** tutorial/consuming_packages/tool_requires/conanfile.txt of conan-io/examples2 at 0b344688d1add58a6a4ef8d5e5f10c9f90fa1943. */
export const toolRequiresConanfile = `[requires]
zlib/1.3.1

[tool_requires]
cmake/3.27.9

[generators]
CMakeDeps
CMakeToolchain
`;

/** tutorial/consuming_packages/conanfile_py/conanfile.py of the same commit, its requirements. */
export const conanfilePy = `    def requirements(self):
        self.requires("zlib/1.3.1")

    def build_requirements(self):
        self.tool_requires("cmake/3.27.9")
`;

const recipes = 'https://raw.githubusercontent.com/conan-io/conan-center-index/master/recipes/fmt';

export const fmtUrls = {
  config: `${recipes}/config.yml`,
  conandata: `${recipes}/all/conandata.yml`,
};

/** recipes/fmt/config.yml of conan-io/conan-center-index at cd77244335d1412697070639d84a3bfea9702445, two versions. */
export const fmtConfig = `versions:
  "12.2.1":
    folder: all
  "12.2.0":
    folder: all
`;

/** recipes/fmt/all/conandata.yml of the same commit, two versions. */
export const fmtConandata = `sources:
  "12.2.1":
    url: "https://github.com/fmtlib/fmt/releases/download/12.2.1/fmt-12.2.1.zip"
    sha256: "870a49acec5bcdab236aeea834ebd7f0b8548a7d8cea33c996b6873a37f2d50c"
  "12.2.0":
    url: "https://github.com/fmtlib/fmt/releases/download/12.2.0/fmt-12.2.0.zip"
    sha256: "a2f4a8d51178f954e4c339007f77edd76ba0cb2e36f87a48e5a5403d9be5878f"
`;
