//! Assertions per language: each snippet holds exactly the assertions its case expects.

fn assertions(path: &str, source: &str) -> usize {
    tolva_metrics::analyze_source(path, source.as_bytes())
        .expect("a supported language")
        .assertions
}

#[test]
fn counts_the_assertions_of_each_language() {
    let cases = [
        (
            "a.test.ts",
            "it('adds', () => {\n  expect(add(1, 2)).toBe(3);\n  expect<number>(x).not.toEqual(1);\n  assert.equal(a, b);\n  t.is(a, b);\n  run(expect);\n  expect.assertions(2);\n});\n",
            4,
        ),
        (
            "a.test.js",
            "x.should.equal(1);\nsinon.assert.calledOnce(spy);\nassert(ok);\nconsole.log(a);\n",
            3,
        ),
        (
            "test_a.py",
            "def test_a(self):\n    assert a == 1\n    self.assertEqual(a, b)\n    mock.assert_called_once_with(1)\n    with pytest.raises(ValueError):\n        f()\n    print(a)\n",
            4,
        ),
        (
            "a_test.go",
            "package a\nfunc TestA(t *testing.T) {\n\tif a != 1 {\n\t\tt.Errorf(\"a = %d\", a)\n\t}\n\tassert.Equal(t, 1, a)\n\trequire.NoError(t, err)\n\tfmt.Println(a)\n}\n",
            3,
        ),
        (
            "a.rs",
            "#[test]\nfn a() {\n    assert_eq!(a, 1);\n    assert!(ok);\n    pretty_assertions::assert_ne!(a, b);\n    debug_assert!(x);\n    println!(\"{a}\");\n}\n",
            4,
        ),
        (
            "ATest.java",
            "class ATest {\n  void a() {\n    assertEquals(1, a);\n    Assertions.assertThat(a).isEqualTo(1);\n    verify(mock).run();\n    assert a == 1;\n    System.out.println(a);\n  }\n}\n",
            4,
        ),
        (
            "a_spec.rb",
            "it 'adds' do\n  expect(add(1, 2)).to eq(3)\n  expect { boom }.to raise_error(Boom)\n  is_expected.to be_valid\n  a.should eq 1\n  assert_equal 1, a\n  refute a.nil?\n  puts a\nend\n",
            6,
        ),
    ];
    for (path, source, expected) in cases {
        assert_eq!(assertions(path, source), expected, "{path}");
    }
}

#[test]
fn a_file_without_assertions_leaves_the_field_out() {
    let file = tolva_metrics::analyze_source("a.ts", b"export const a = 1;\n").expect("typescript");
    let json = serde_json::to_value(&file).expect("serializable");
    assert!(json.get("assertions").is_none());
}
