const scope = 'Before/after observations only; not a sandbox or proof of which process caused a change.';

export function safeText(value) {
  return JSON.stringify(String(value)).slice(1, -1).replace(/[\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}
function md(value) {
  return safeText(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/[|`*_\[\]]/g, c => `\\${c}`);
}
export function formatReport(report, format) {
  if (format === 'json') return JSON.stringify(report, null, 2) + '\n';
  const count = report.changes.filter(x => !x.allowed).length;
  const command = !report.command.started ? 'not started' : report.command.signal ? `signal ${safeText(report.command.signal)}` : `exit ${report.command.exitCode}`;
  const title = `Test Footprint: ${report.status} | command ${command} | ${count} unexpected changes`;
  const lines = format === 'markdown' ? [`# ${title}`, '', scope, '', '| Change | Root | Path | Allowed |', '| --- | --- | --- | --- |'] : [title, scope, ''];
  for (const change of report.changes.slice(0, 100)) {
    if (format === 'markdown') lines.push(`| ${change.change} | ${change.root} | ${md(change.path)} | ${change.allowed ? 'yes' : 'no'} |`);
    else lines.push(`${change.allowed ? 'ALLOW' : 'CHECK'} ${change.change.padEnd(8)} ${change.root} / ${safeText(change.path)}`);
  }
  if (report.changes.length > 100) lines.push('', `${report.changes.length - 100} more changes omitted here. Use --format json for the full list.`);
  if (!report.changes.length) lines.push('', report.status === 'complete' ? 'No persistent changes observed in the selected roots.' : 'No complete change inventory is available.');
  if (report.errors.length) lines.push('', ...report.errors.map(e => `ERROR: ${safeText(e)}`));
  lines.push('', 'Reports omit file contents; relative filenames may still be sensitive.');
  return lines.join('\n') + '\n';
}
