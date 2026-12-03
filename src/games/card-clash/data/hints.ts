// 🔍 Hint lifeline: what the caller learns about each opponent's top card.
// Countries → continent. Animals → a broad group. Loose on purpose: a few
// animals sit in the nearest group (spiders, scorpions, worms and snails
// under Insect; the poison dart frog under Reptile; whales, dolphins, seals
// and sea otters under Sea creature; the penguin under Bird).
// Rulers → region. Legends → field.
import type { ClashCard } from './types';

type Hint = { emoji: string; label: string };

const CONTINENTS = {
    africa: { emoji: '🌍', label: 'Africa' },
    asia: { emoji: '🌏', label: 'Asia' },
    europe: { emoji: '🏰', label: 'Europe' },
    northAmerica: { emoji: '🌎', label: 'North America' },
    southAmerica: { emoji: '🌎', label: 'South America' },
    oceania: { emoji: '🏝️', label: 'Oceania' },
} as const;

const GROUPS = {
    bird: { emoji: '🐦', label: 'Bird' },
    sea: { emoji: '🌊', label: 'Sea creature' },
    insect: { emoji: '🐜', label: 'Insect' },
    mammal: { emoji: '🐾', label: 'Mammal' },
    reptile: { emoji: '🐍', label: 'Reptile' },
} as const;

const C = (cont: keyof typeof CONTINENTS, codes: string) =>
    Object.fromEntries(codes.split(' ').map((c) => [`c-${c}`, cont]));
const COUNTRY_CONTINENT: Record<string, keyof typeof CONTINENTS> = {
    ...C('africa', 'dz cd eg et ga ke ly mg mu ma na ng rw sc za tz ug'),
    ...C('asia', 'af bh bd bt bn cn ge in id ir il jp kz kw la my mv mn mm np pk ph qa sa sg kr lk th tr ae uz vn'),
    ...C('europe', 'at be hr cz dk ee fi fr de gr hu is ie it lu mt nl no pl pt ro ru si es se ch ua gb'),
    ...C('northAmerica', 'bs ca cr cu do jm mx pa us'),
    ...C('southAmerica', 'ar bo br cl co ec gy pe sr ve'),
    ...C('oceania', 'au fj nz pg'),
};

const A = (group: keyof typeof GROUPS, ids: string) =>
    Object.fromEntries(ids.split(' ').map((id) => [`a-${id}`, group]));
const ANIMAL_GROUP: Record<string, keyof typeof GROUPS> = {
    ...A('bird', 'bluebird chicken crow eagle emperor-penguin flamingo greylag-goose mallard-duck mute-swan parrot peacock pigeon snowy-owl wild-turkey'),
    ...A('sea', 'blue-whale bottlenose-dolphin box-jellyfish clownfish giant-pacific-octopus giant-squid great-white-shark harbour-seal humpback-whale lobster oyster pufferfish red-king-crab sailfish sea-otter shrimp'),
    ...A('insect', 'cockroach cricket earthworm garden-snail honeybee housefly ladybird leafcutter-ant monarch-butterfly mosquito rhinoceros-beetle scorpion tarantula'),
    ...A('reptile', 'gal-pagos-tortoise king-cobra komodo-dragon poison-dart-frog saltwater-crocodile'),
    ...A('mammal', 'african-elephant bactrian-camel beaver bison brown-bear brown-rat cat cheetah chimpanzee cow dog donkey dromedary-camel giant-panda giraffe goat gorilla grey-wolf hamster hedgehog hippo honey-badger horse house-mouse koala lion llama moose orangutan pig polar-bear rabbit raccoon red-deer red-fox red-kangaroo red-squirrel sheep skunk sloth tiger vampire-bat water-buffalo white-rhino wild-boar zebra'),
};

const REGIONS = {
    india: { emoji: '🛕', label: 'India & South Asia' },
    mideast: { emoji: '🏜️', label: 'Middle East & Africa' },
    eastAsia: { emoji: '🏯', label: 'East & Central Asia' },
    europe: { emoji: '🏰', label: 'Europe' },
    americas: { emoji: '🌎', label: 'Americas & Pacific' },
} as const;

const FIELDS = {
    science: { emoji: '🔬', label: 'Science & maths' },
    inventor: { emoji: '💡', label: 'Inventor' },
    art: { emoji: '🎨', label: 'Art & music' },
    writer: { emoji: '✍️', label: 'Writer' },
    explorer: { emoji: '🧭', label: 'Explorer' },
    thinker: { emoji: '💭', label: 'Thinker & changemaker' },
    screen: { emoji: '🎬', label: 'Screen, stage & sport' },
} as const;

const R = (region: keyof typeof REGIONS, ids: string) =>
    Object.fromEntries(ids.split(' ').map((id) => [`r-${id}`, region]));
const RULER_REGION: Record<string, keyof typeof REGIONS> = {
    ...R('india', 'chandragupta-maurya ashoka kanishka samudragupta chandragupta-ii harsha pulakeshin-ii rajaraja-chola-i rajendra-chola-i krishnadevaraya rani-durgavati sher-shah-suri akbar shah-jahan marthanda-varma ahilyabai-holkar ranjit-singh rani-lakshmibai'),
    ...R('mideast', 'hammurabi hatshepsut akhenaten tutankhamun ramesses-ii nebuchadnezzar-ii cyrus-the-great darius-i xerxes-i cleopatra zenobia harun-al-rashid saladin sundiata-keita mansa-musa mehmed-ii suleiman-the-magnificent queen-nzinga shaka-zulu menelik-ii'),
    ...R('eastAsia', 'qin-shi-huang emperor-wu-of-han taizong-of-tang wu-zetian genghis-khan kublai-khan timur jayavarman-vii king-sejong oda-nobunaga tokugawa-ieyasu kangxi-emperor qianlong-emperor empress-dowager-cixi emperor-meiji king-chulalongkorn'),
    ...R('europe', 'leonidas alexander-the-great julius-caesar augustus nero marcus-aurelius constantine-the-great boudica attila-the-hun justinian-i charlemagne cnut-the-great william-the-conqueror richard-the-lionheart vlad-the-impaler isabella-i-of-castile henry-viii charles-v ivan-the-terrible elizabeth-i louis-xiv peter-the-great frederick-the-great catherine-the-great napoleon queen-victoria elizabeth-ii'),
    ...R('americas', 'pakal-the-great pachacuti montezuma-ii atahualpa kamehameha-i'),
};

const L = (field: keyof typeof FIELDS, ids: string) =>
    Object.fromEntries(ids.split(' ').map((id) => [`l-${id}`, field]));
const LEGEND_FIELD: Record<string, keyof typeof FIELDS> = {
    ...L('science', 'archimedes euclid hypatia aryabhata sushruta al-khwarizmi ibn-sina copernicus galileo-galilei isaac-newton charles-darwin gregor-mendel louis-pasteur marie-curie albert-einstein srinivasa-ramanujan c-v-raman jagadish-chandra-bose rosalind-franklin alan-turing ada-lovelace stephen-hawking a-p-j-abdul-kalam'),
    ...L('inventor', 'johannes-gutenberg james-watt alfred-nobel thomas-edison alexander-graham-bell nikola-tesla wright-brothers henry-ford guglielmo-marconi steve-jobs'),
    ...L('art', 'leonardo-da-vinci michelangelo tansen tyagaraja wolfgang-amadeus-mozart ludwig-van-beethoven raja-ravi-varma vincent-van-gogh pablo-picasso frida-kahlo m-s-subbulakshmi lata-mangeshkar'),
    ...L('writer', 'homer kalidasa william-shakespeare jane-austen charles-dickens leo-tolstoy mark-twain rabindranath-tagore agatha-christie j-r-r-tolkien vaikom-muhammad-basheer'),
    ...L('explorer', 'xuanzang marco-polo ibn-battuta zheng-he christopher-columbus vasco-da-gama ferdinand-magellan james-cook roald-amundsen amelia-earhart edmund-hillary tenzing-norgay yuri-gagarin neil-armstrong kalpana-chawla'),
    ...L('thinker', 'confucius sun-tzu socrates aristotle chanakya florence-nightingale abraham-lincoln helen-keller mahatma-gandhi martin-luther-king-jr nelson-mandela'),
    ...L('screen', 'charlie-chaplin jesse-owens dhyan-chand milkha-singh satyajit-ray elvis-presley bruce-lee muhammad-ali pele bob-marley freddie-mercury michael-jackson'),
};

export const hintFor = (card: ClashCard | undefined): Hint | undefined => {
    if (!card) return undefined;
    const cont = COUNTRY_CONTINENT[card.id];
    if (cont) return CONTINENTS[cont];
    const group = ANIMAL_GROUP[card.id];
    if (group) return GROUPS[group];
    const region = RULER_REGION[card.id];
    if (region) return REGIONS[region];
    const field = LEGEND_FIELD[card.id];
    return field ? FIELDS[field] : undefined;
};

export const HINT_KIND: Record<'countries' | 'animals' | 'rulers' | 'legends', string> = {
    countries: 'continent',
    animals: 'animal group',
    rulers: 'region',
    legends: 'field',
};
