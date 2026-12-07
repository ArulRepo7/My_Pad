import { dateSchema } from "./models";
test("validates calendar dates including leap years", () => {
  expect(dateSchema.safeParse("2024-02-29").success).toBe(true);
  for (const input of ["2026-02-29", "2026-04-31", "2026-13-01", "30/11/2026"])
    expect(dateSchema.safeParse(input).success).toBe(false);
});
