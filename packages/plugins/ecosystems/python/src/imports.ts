/** Distributions whose import name is not their normalized project name. */
const knownModules: Record<string, string[]> = {
  attrs: ['attr', 'attrs'],
  beautifulsoup4: ['bs4'],
  'opencv-python': ['cv2'],
  'opencv-python-headless': ['cv2'],
  pillow: ['PIL'],
  protobuf: ['google.protobuf'],
  pyjwt: ['jwt'],
  'python-dateutil': ['dateutil'],
  'python-dotenv': ['dotenv'],
  'python-multipart': ['multipart', 'python_multipart'],
  pyyaml: ['yaml'],
  'scikit-learn': ['sklearn'],
  setuptools: ['setuptools', 'pkg_resources'],
};

/** The module names code imports a distribution by: known exceptions, else `a-b.c` → `a_b_c`. */
export function importNames(name: string): string[] {
  const normalized = name.toLowerCase().replace(/[-_.]+/g, '-');
  return knownModules[normalized] ?? [normalized.replaceAll('-', '_')];
}
