// A mailto draft keeps brief details on the visitor's own device.
export function draft(address,kind,idea,timing,ref='') {
  const subject='Looks Good Labs / '+kind+' inquiry'
  const body=['Hi Dylan,','','I’d like to discuss a project.','Project type: '+kind,
    ...(ref?['Playground reference: '+ref]:[]),'',idea.trim(),
    ...(timing.trim()?['','Budget and timing: '+timing.trim()]:[]),''].join('\r\n')
  return 'mailto:'+address+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)
}
