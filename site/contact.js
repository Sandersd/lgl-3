// A mailto draft keeps brief details on the visitor's own device.
export function draft(address,kind,idea,timing,ref='') {
  const subject='Looks Good Labs / '+kind+' inquiry'
  const body=['Hi Dylan,','','I’d like to discuss a project.','Project type: '+kind,
    ...(ref?['Playground reference: '+ref]:[]),'',idea.trim(),
    ...(timing.trim()?['','Budget and timing: '+timing.trim()]:[]),''].join('\r\n')
  return 'mailto:'+address+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)
}

// Keep the price and recipient independent of any pasted link or bug report.
export function repairDraft(address,problem) {
  const subject='Looks Good Labs / $425 repair request'
  const body=['Hi Dylan,','','Please review one React or Node.js issue for the US$425 fixed fee.','',
    problem.trim()||'Page or public URL:\r\nSteps to reproduce:\r\nExpected result:\r\nActual result:',
    '','Please confirm the scope and start time before invoicing.',
    'The 48 hours start after we agree on the issue and you have repository access, reproduction steps and a test environment.'
  ].join('\r\n')
  return 'mailto:'+address+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)
}
