/**
 * The vocabulary every routing profile is written in, kept apart from the
 * profiles themselves so that a profile for one kind of network can be
 * defined without importing the profiles for another. `routing-profile.ts`
 * re-exports all of it, so nothing outside this package has to know.
 */
/**
 * Stable numeric ids written into compiled graphs. They are part of the file
 * format, so a value is never reused for a different profile; 0 is reserved
 * for graphs compiled before profiles were recorded, which were all cars.
 */
export const ProfileId = {
    unspecified: 0,
    car: 1,
    truck: 2,
    motorcycle: 3,
    bicycle: 4,
    pedestrian: 5,
    train: 6,
    metro: 7,
};
