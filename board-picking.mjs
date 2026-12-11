// Prioritize the destination on the selected floor over overlapping figures.
export function resolveBoardPick({ cell, choices, actionHits = [], pieceHits, selected, level }) {
  if (cell && choices.some(a => a.x === cell.x && a.y === cell.y && a.z === level)) return cell;
  if (actionHits.length) return actionHits[0];
  const sameFloor = pieceHits.find(p => p.z === level);
  if (sameFloor) return sameFloor;
  if (selected && cell) return cell;
  return pieceHits[0] || cell || null;
}
