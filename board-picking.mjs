// Prioritize the destination on the selected floor over overlapping figures.
export function resolveBoardPick({ cell, choices, pieceHits, selected, level }) {
  if (cell && choices.some(a => a.x === cell.x && a.y === cell.y && a.z === level)) return cell;
  const sameFloor = pieceHits.find(p => p.z === level);
  if (sameFloor) return sameFloor;
  if (selected && cell) return cell;
  return pieceHits[0] || cell || null;
}
