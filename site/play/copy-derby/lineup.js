// A direct race previews the edit under the glass. A hand-picked stable takes priority.
export function buildField(selected,stable,proof,includeProof,house){
 const saved=selected.map(id=>stable.find(h=>h.id===id)).filter(Boolean)
 const field=includeProof||!saved.length?[proof,...saved.slice(0,3)]:saved
 if(field.length===1)field.push(house)
 return field
}
