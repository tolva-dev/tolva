//! What each language table counts as an exported function and as its documentation.

use tolva_metrics::{FunctionMetrics, analyze_source};

/// (name, exported, documented) of every function in `source`, measured as `path`.
fn flags(path: &str, source: &str) -> Vec<(String, bool, bool)> {
    let file = analyze_source(path, source.as_bytes()).expect("a supported language");
    file.functions
        .into_iter()
        .map(
            |FunctionMetrics {
                 name,
                 exported,
                 documented,
                 ..
             }| (name, exported, documented),
        )
        .collect()
}

fn expect(path: &str, source: &str, expected: &[(&str, bool, bool)]) {
    let expected: Vec<_> = expected
        .iter()
        .map(|(name, exported, documented)| (name.to_string(), *exported, *documented))
        .collect();
    assert_eq!(flags(path, source), expected, "{path}");
}

#[test]
fn typescript_exports_through_export_statements_and_lists() {
    let source = "/** Adds. */
export function add() {}
function hidden() {}
function listed() {}
/** Doubles. */
export const double = () => 2;
export class Cart {
  /** Totals. */
  total() {}
  private secret() {}
  protected guarded() {}
  #own() {}
}
export { listed };
";
    expect(
        "a.ts",
        source,
        &[
            ("add", true, true),
            ("hidden", false, false),
            ("listed", true, false),
            ("double", true, true),
            ("total", true, true),
            ("secret", false, false),
            ("guarded", false, false),
            ("#own", false, false),
        ],
    );
}

#[test]
fn javascript_needs_a_jsdoc_comment_and_skips_nested_functions() {
    let source = "// Not a doc comment.
export function run() {
  const inner = () => 1;
  return inner();
}
";
    expect(
        "a.js",
        source,
        &[("run", true, false), ("inner", false, false)],
    );
}

#[test]
fn python_reads_docstrings_and_leading_underscores() {
    let source = "def shown():
    \"\"\"Documented.\"\"\"
    return 1

# A comment is not a docstring.
def plain():
    return 2

def _hidden():
    \"\"\"Private.\"\"\"
";
    expect(
        "a.py",
        source,
        &[
            ("shown", true, true),
            ("plain", true, false),
            ("_hidden", false, true),
        ],
    );
}

#[test]
fn go_exports_capitalized_names_documented_by_any_adjacent_comment() {
    let source = "package a

// Run runs.
func Run() {}

func helper() {}

// Detached.

func Stop() {}
";
    expect(
        "a.go",
        source,
        &[
            ("Run", true, true),
            ("helper", false, false),
            ("Stop", true, false),
        ],
    );
}

#[test]
fn rust_exports_pub_items_documented_past_attributes() {
    let source = "/// Runs.
#[inline]
pub fn run() {}
// Plain.
pub fn plain() {}
/// Crate only.
pub(crate) fn inner() {}
";
    expect(
        "a.rs",
        source,
        &[
            ("run", true, true),
            ("plain", true, false),
            ("inner", false, true),
        ],
    );
}

#[test]
fn java_exports_public_methods_documented_by_javadoc() {
    let source = "class A {
  /** Runs. */
  public void run() {}
  /* Plain. */
  public void plain() {}
  private void hidden() {}
}
";
    expect(
        "A.java",
        source,
        &[
            ("A::run", true, true),
            ("A::plain", true, false),
            ("A::hidden", false, false),
        ],
    );
}

#[test]
fn ruby_hides_methods_after_private_and_reads_comments() {
    let source = "class A
  # Runs.
  def run; end

  def plain; end

  private def helper; end

  private

  def hidden; end

  public

  def shown; end
end
";
    expect(
        "a.rb",
        source,
        &[
            ("run", true, true),
            ("plain", true, false),
            ("helper", false, false),
            ("hidden", false, false),
            ("shown", true, false),
        ],
    );
}

#[test]
fn halstead_counts_operators_and_operands() {
    let file = analyze_source("a.py", b"def f(a):\n    return a + 1\n").expect("python");
    let halstead = &file.functions[0].halstead;
    assert_eq!(
        (
            halstead.distinct_operators,
            halstead.distinct_operands,
            halstead.operators,
            halstead.operands,
        ),
        (5, 3, 5, 4),
        "def ( : return + over f a a 1"
    );
    assert_eq!(
        (halstead.volume, halstead.difficulty, halstead.effort),
        (27.0, 3.33, 90.0)
    );
}
