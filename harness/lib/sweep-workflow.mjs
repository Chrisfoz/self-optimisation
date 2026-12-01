import { requiredProviders, renderCallerWorkflow, SHARED_HARNESS_REPOSITORY } from './scaffold.mjs';

export function renderSweepWorkflow(template, answers) {
  const shared = answers.sharedHarness;
  let checkout = '';
  if (shared) {
    renderCallerWorkflow(answers); // Validate the repository and immutable pin.
    checkout = [
      '      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683',
      '        with:',
      '          repository: ' + (shared.repository || SHARED_HARNESS_REPOSITORY),
      '          ref: ' + shared.ref,
      '          path: engine',
      '          persist-credentials: false',
    ].join('\n');
  }
  const keys = requiredProviders(answers).map(({envKey}) => {
    if (!/^[A-Z][A-Z0-9_]*$/.test(envKey)) throw Error('Invalid provider key name');
    const value = envKey === 'GOOGLE_API_KEY' ? 'secrets.GOOGLE_API_KEY || secrets.GEMINI_API_KEY' : 'secrets.' + envKey;
    return '          ' + envKey + ': ${{ ' + value + ' }}';
  });
  const flags = requiredProviders(answers).map(({envKey}) => {
    const test = envKey === 'GOOGLE_API_KEY' ? "secrets.GOOGLE_API_KEY != '' || secrets.GEMINI_API_KEY != ''" : "secrets." + envKey + " != ''";
    return '          PRESENT_' + envKey + ': ${{ ' + test + ' }}';
  });
  return template.replace('{{KEY_FLAGS}}', flags.join('\n')).replace('{{HARNESS_CHECKOUT}}', checkout).replaceAll('{{HARNESS_DIR}}', shared ? '../engine/harness' : './harness').replace('{{KEYS}}', keys.join('\n'));
}
