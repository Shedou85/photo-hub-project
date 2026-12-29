/** Photos in public/demo-gallery, from Unsplash (free licence), in the order of their numbers. */
const PHOTOGRAPHERS = [
  'fotopettine', 'fallonmichaeltx', 'kmac3398', 'casiofivel', 'staceyvandas',
  'nomadicfitlust', 'celala', 'tompumford', 'vadimparipaphotography', 'rhamely',
  'trfotografi', 'jaakkoperala', 'ericalves', 'jaakkoperala', 'tomthephotographer',
  'whitecanvascreative', 'whitecanvascreative', 'elmartinbaron', 'jonathanborba', 'tim_stagge',
];

export const DEMO_CREDITS = [...new Set(PHOTOGRAPHERS)];

const COVER = '08';

const photos = PHOTOGRAPHERS.map((_, index) => {
  const number = String(index + 1).padStart(2, '0');
  return {
    id: `demo-${number}`,
    filename: `wedding-${number}.jpg`,
    storagePath: `/demo-gallery/${number}.webp`,
    // The cover is shown across the whole screen
    thumbnailPath: `/demo-gallery/${number}${number === COVER ? '' : '-small'}.webp`,
  };
});

/** The same shape as the collection that the server returns for a client's link. */
export const demoCollection = (t) => ({
  name: t('demo.galleryName'),
  clientName: t('demo.clientName'),
  status: 'SELECTING',
  coverPhotoId: `demo-${COVER}`,
  proFeatures: true,
  selections: [],
  photos,
});
