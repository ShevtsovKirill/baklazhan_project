/** Полных лет на сегодня (та же логика, что в src/lib/age.ts фронтенда) */
export function calculateAge({ day, month, year }, today = new Date()) {
  let age = today.getFullYear() - year;
  const currentMonth = today.getMonth() + 1;
  if (currentMonth < month || (currentMonth === month && today.getDate() < day)) age -= 1;
  return age;
}
