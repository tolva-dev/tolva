import type { PypiRelease } from './pypi.ts';

const files = 'https://files.pythonhosted.org/packages';

/** `GET https://pypi.org/pypi/idna/<version>/json`, recorded 2026-11-30 and trimmed to the fields read. */
export const idnaReleases: Record<'3.9' | '3.10', PypiRelease> = {
  '3.9': {
    info: {
      project_urls: {
        Changelog: 'https://github.com/kjd/idna/blob/master/HISTORY.rst',
        'Issue tracker': 'https://github.com/kjd/idna/issues',
        Source: 'https://github.com/kjd/idna',
      },
      requires_dist: ['ruff>=0.6.2; extra == "all"', 'mypy>=1.11.2; extra == "all"'],
      yanked: false,
      yanked_reason: null,
    },
    urls: [
      {
        filename: 'idna-3.9-py3-none-any.whl',
        packagetype: 'bdist_wheel',
        size: 71671,
        url: `${files}/6d/15/61933d1999bc5ad8cad612d67f02fa5b16a423076ea0816e39c2e797af12/idna-3.9-py3-none-any.whl`,
      },
      {
        filename: 'idna-3.9.tar.gz',
        packagetype: 'sdist',
        size: 191636,
        url: `${files}/00/6f/93e724eafe34e860d15d37a4f72a1511dd37c43a76a8671b22a15029d545/idna-3.9.tar.gz`,
      },
    ],
  },
  '3.10': {
    info: {
      project_urls: {
        Changelog: 'https://github.com/kjd/idna/blob/master/HISTORY.rst',
        'Issue tracker': 'https://github.com/kjd/idna/issues',
        Source: 'https://github.com/kjd/idna',
      },
      requires_dist: ['ruff>=0.6.2; extra == "all"', 'mypy>=1.11.2; extra == "all"'],
      yanked: false,
      yanked_reason: null,
    },
    urls: [
      {
        filename: 'idna-3.10-py3-none-any.whl',
        packagetype: 'bdist_wheel',
        size: 70442,
        url: `${files}/76/c6/c88e154df9c4e1a2a66ccf0005a88dfb2650c1dffb6f5ce603dfbd452ce3/idna-3.10-py3-none-any.whl`,
      },
      {
        filename: 'idna-3.10.tar.gz',
        packagetype: 'sdist',
        size: 190490,
        url: `${files}/f1/70/7703c29685631f5a7590aa73f1f1d3fa9a380e654b86af429e0934a32f7d/idna-3.10.tar.gz`,
      },
    ],
  },
};

export const releaseUrl = (version: string) => `https://pypi.org/pypi/idna/${version}/json`;
