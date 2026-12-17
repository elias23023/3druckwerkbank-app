/**
 * English production prompts for the 3Druckwerkbank art set in Higgsfield / Nano Banana 3.
 * Data only. No generator, upload, download, account or filesystem access.
 *
 * A null reference starts a new master. For islands attach the corresponding
 * EXISTING day sprite as a geometry guide, padded on the requested canvas.
 * The other IDs point to APPROVED masters in this run. Relight the day master
 * on its original canvas or the white-matte template from island-nacht.mjs.
 * Keep the day mask and verify registration before publishing. Numbers below
 * are targets for the trimmed sprite, not a guarantee of generated geometry.
 */
const paragraph = (...parts) => parts.filter(Boolean).join('\n\n');

const clearSummit = 'No crosses, summit markers or crucifixes on any peaks, buildings, roofs or in the background.';
const clock = 'Retain the perspective of the painted gable clock. Its center is at 39.06% from the left and 22.47% down the tight sprite. Its horizontal radius is 3.22% of the sprite width and vertical radius 5.51% of the sprite height. Keep a thin, gently worn brass bezel around a blank matte anthracite disc. No hands, numbers, ticks, center pin or reflections across the dial. The live clock is overlaid later.';
const vent = 'Place the opening below the chimney cap at 44.02% from the left and 2.13% from the top of the trimmed sprite. Keep the air above it completely clear. Leave out smoke, steam, heat distortion and machine status lights. The dedicated printer work light stays off.';
const board = 'The oak photo board must stay flat and square to camera. Its empty, solid honey-colored wooden face occupies x 26.7% to 73.36%, y 6.09% to 41.35% in the tight sprite. Keep that entire area opaque and unobstructed. All fasteners and edge shadows stay outside it.';
const easel = 'The perfectly frontal picture frame has an empty cut-through opening at x 30.34% to 71.87%, y 17.45% to 46.42% of the cropped sprite. Preserve a clear transparent aperture through the frame, including all four corners. No canvas, photo, glass, tree, easel support or crossbar inside it.';

// Sign measurements follow SCHILD_BOX in src/scene/Island.tsx.
// id, cropped width × height, glass [left, top, width, height] in percent, subject, light cues, overlay
const main = [
  ['druck', '2048 × 1548', [36.52, 72.8, 27.1, 6.98],
    'Just left of center, a square larch print workshop with a flat shingled cap, a persimmon side door and a single clear front window. Beyond the faint double reflection, show one enclosed charcoal FDM printer, a fine nozzle above the open rim of a half-built tangerine spiral vase and a clean, level bed. A teal lattice bowl and a small ivory gear rest on the sill. One correctly wound spool beside the door. A low mountain pine sheltering blue gentians on the right, two unlit path lanterns and worn boot marks in pale gravel.',
    'the two low path lanterns and the sheltered light over the shelf. Keep the spiral vase visible by soft window bounce',
    vent],
  ['heute', '2048 × 1362', [38.96, 69.9, 21.88, 9.03],
    'A little left of center, an open summit pavilion on a low coping of hand-fit limestone. A steep, broad larch gable faces the lens. Beneath it, a bench holds two fleeces, one folded askew beside a small blue enamel mug. Red geraniums spill from two shallow window boxes. A pair of unlit, hooded lanterns frames the entrance. A narrow, polished footpath curves around a low pine on the right to the morning viewing ledge.',
    'the two porch lanterns, grazing the undersides of the beams and picking out the fleece and red flowers',
    clock],
  ['projekte', '2048 × 1532', [36.87, 73.3, 25.73, 10.38],
    'Toward the right edge, a steep A-frame carpentry cabin of dark split larch shakes. Two broad barn-red sliding doors stand open, framing a pale workbench, a hand drill and a shaded task lamp. A tiny topping-out fir with two faded red ribbons sits at the ridge. Left of the doors, a half-shaped plank rests on a low sawhorse. Fresh curls of wood collect on the sheltered side. A small bundle of offcuts and one mountain pine anchor the far left.',
    'the task lamp in the open doorway, making a warm trapezoid on the shavings, with a faint rim on the topping-out fir'],
  ['material', '2040 × 1708', [34.02, 66.16, 33.53, 7.2],
    'A traditional raised larch granary on four short stone feet, right of center. Its wide doors fold outward to reveal three shelves of real 1.75 mm FDM filament spools stored on edge, turned slightly so a central bore and both flanges read clearly. Tight parallel windings run from vermilion and gold to pine green, teal and plum. One translucent amber roll is almost spent. A wooden handcart waits beside the threshold with a single spare spool, a low shelf light above. Leave room for a pine on the left.',
    'the existing shelf light, making fine amber arcs on the windings and keeping the teal and vermilion reels distinct'],
  ['wetter', '2048 × 1608', [33.94, 73.88, 32.08, 7.71],
    'Just left of center, a weather tower rises from battered limestone into a shingled timber lookout with wraparound windows and a compact verdigris hip roof. Keep the entire vane and three-cup anemometer on their short mast well inside the frame. On the right stand a white louvred instrument shelter on legs, a cylindrical rain gauge and one faded red-and-cream windsock. Small remnants of old snow under a dwarf pine, dark gravel wet from meltwater and a single unlit lamp by the tower door.',
    'the window band of the tower and its entrance lamp. Distinguish the white weather shelter with soft sky fill, without a halo on the vane'],
  ['archiv', '2048 × 1656', [34.38, 71.14, 31.69, 7.91],
    'Right of center, a centuries-old Swiss stone pine with a red, twisted trunk and low spreading crown, its highest needles entirely inside the frame. Two dark copper lanterns hang on short loops from the lowest bough. A circular bench holds a woven blanket. On the left, a low stone archive lodge. Through its half-open, iron-strapped larch door see one shelf of linen boxes, clothbound volumes and a finished wooden model. Moss runs along the shaded edge of the shingle roof. A few old cones have rolled onto the path.',
    'the two suspended lanterns and the archive room. Leave the pine silhouette crisp, with a small amber pool on the blanket and stone threshold'],
];

// id, cropped width × height, subject, light cues, optional photo overlay
const projects = [
  ['bereich-garten', '2048 × 1294',
    'A small glass greenhouse with hand-cut larch rafters on the left, two raised beds with red chard and sage in front. A low potting shelter with a shaded lamp opens toward a gnarled apple tree on the right. Beneath it, a bench faces a lily pond crossed by stepping stones. A bright, narrow cascade spills over the front edge just right of center. Let two pink water lilies catch the light.',
    'the potting-shelf lamp behind greenhouse glass. Let one broken reflection follow the lily pads, with a cold glint on the falling water'],
  ['art-halterung', '2048 × 1279',
    'Left, an open larch mounting shop with a pale pegboard and neatly hung clamps below a small shaded lamp. A curved wooden footbridge crosses the narrow stream descending to a front-left waterfall. A wind-bent pine shades a simple timber corner jig and a stone table on the right. Set a single red angle bracket and a steel caliper there with a faint line of chalk dust.',
    'the lamp over the clamps. Catch a thin highlight along the caliper jaws and the curved handrail'],
  ['art-gehaeuse', '1988 × 1384',
    'A transparent measuring hut with narrow bronze mullions tucked into the left bank. An adjustable inspection light hangs over a mat and sensing probes. Two precisely fitting halves of a dark printed electronics enclosure lie open on the foreground stone slab with a small copper gasket between them. On the right, a maple canopy frames the stream and its low waterfall at the front-right lip.',
    'the measuring light behind the glass. Hold a crisp reflection on the enclosure seam and a faint edge of sky on the maple'],
  ['art-organizer', '2048 × 1434',
    'Right, a green-roofed garden shed with an open wall of fitted pine cubbies and a single shelf lamp. A table in front has three nested terracotta trays and one turquoise organizer with snug compartments. One wooden drawer is still pulled out. On the left, an apple tree shades a pale bench above a water-lily pool, with a slim spillway down the front-left face.',
    'the shelf lamp in the cubbies. Keep the open drawer gently lit and the little pool in cool reflected sky'],
  ['art-reparatur', '2048 × 1278',
    'A low, stone-walled repair hut on the right, trailing clematis along its roof. A gooseneck lamp arches over two meshing gears and a repaired cream handle whose fine dovetail joint is just visible. A miniature stone arch spans a clear brook. An old fruit tree and a bench balance the left bank, with water dropping from the center of the near rim.',
    'the bent repair lamp, leaving a delicate trace of warmth on the gear teeth and under the arch'],
  ['bereich-werkstatt', '2048 × 1469',
    'An open machine shed on the left, its wood tool wall, drill press, leather apron and enamel ceiling lamp visible. A water channel passes under a small stone footbridge to a modest central waterfall. A broad old oak twists above a woven seat on the right. Place the freshly bored offcut neatly on the outdoor workbench, with two matching wood plugs beside it.',
    'the enamel shop lamp and a little reflected light across the bridge, with cool fill beneath the oak branches'],
  ['bereich-haushalt', '2048 × 1425',
    'A honey-stone cottage to the left, shutters folded open on a well-kept kitchen. A wisteria pergola shades a table with one unevenly folded linen cloth and an unlit lantern. A low thyme border runs between the flagstones and a shallow reflecting pool. On the right a pear tree bends over a bench and a small spill falling over the front-right rock.',
    'the kitchen window and table lantern. Catch light through the lower wisteria flowers and on the cloth edge'],
  ['bereich-smarthome', '1848 × 1200',
    'At the rear, a restrained larch garden studio with flush blue-black solar glass above a deep opening. A tiny ivory sensor sits beneath the eave and a recessed lamp hangs above the entrance. Short frosted bollard lamps trace irregular pale stepping stones around a lily pool. An acer with russet leaves shelters a cafe table on the left. A gentle cascade falls over the left lip. On the far right, a single potted rosemary and a low green tree.',
    'the frosted bollards and recessed entrance lamp, preserving individual dim reflections in the pond and dark roof glass'],
  ['bereich-technik', '2048 × 1335',
    'A weathered, believable undershot waterwheel and timber axle on the left, fed by a rocky stream beneath a bent pine. A blackened steel gear links the wheel to its shaft. The open shed on the right contains a small belt-driven lathe, a pendant lamp and oiled tools. A cut steel collar sits on the low table. A thin tail of water drops from the near side left of center.',
    'the pendant above the lathe, with narrow amber reflections on the wet paddles and a cold glint on the collar'],
  ['werkstatt', '1536 × 1728',
    'A compact, open timber work bay draped in ivy, the round planked floor fitting the rock. A stout bench carries one enclosed gray filament printer midway through a tiny ivory climbing hut. A gray swivel chair sits just short of a woven mat. A metal task light, folded square and brass-handled drawer pulls show how often this corner is used.',
    'the articulated task light, tracing a small bright pool on the tiny hut and worn front edge of the bench'],
  ['elektronik', '1772 × 1488',
    'Under a grapevine canopy, a wooden electronics bench with one dark oscilloscope showing a simple curved trace, four small wire reels, a green prototype circuit board and one opened sensor shell. Use realistic fine copper traces and insulated leads coiling away from a compact jointed lamp. The chair is turned toward the open side.',
    'the jointed light over the sensor and gentle green phosphor glow already on the scope trace'],
  ['ideen', '1836 × 1632',
    'An inviting idea alcove. A tilted drawing board on the left holds cream sheets with a faint, wordless side elevation of a flying seed. A cork panel, mechanical pencil and three physical wooden studies of curved forms show the idea growing. A sage armchair and knitted throw sit right of an old storm lantern under an ivy canopy.',
    'the storm lantern by the drawings, keeping the cream sheets legible as shapes and the green chair softly shaded'],
  ['drucker', '1780 × 1352',
    'A single enclosed brushed-steel printer with a softly squared glass door, off-white spool on the left, correctly routed feed tube and a tiny lattice lampshade in progress. It stands on a low four-legged larch bench with two hex keys and a small folding knife laid flat. A sturdy lantern anchors the opposite end. Keep the silhouette freestanding without a shed.',
    'the lantern beside the spool. Let its inverse reflection sit quietly in the smoked printer door'],
  ['projekt-garten', '1732 × 1624',
    'A round plank deck with one timber raised bed and a tiny glass cold frame held ajar by a hinged stay. Red tomatoes bow under a realistic vine trellis on the left. A small white moisture probe sits among young lettuces. A weathered galvanized watering can and one high hanging lamp complete this balcony garden.',
    'the post lamp over the raised bed. One soft highlight connects the watering can and cold frame hinge'],
  ['projekt-haushalt', '1736 × 1652',
    'An open larch kitchenette, one small basin and brushed faucet beneath jars of dry food. A compact slotted organizer holds wooden spoons of different lengths. A checkered towel hangs across the counter, basil leans through a side window, a small dark pendant hangs over the kettle. Warm bread crumbs on an oiled board make it feel lived in.',
    'the kitchen pendant, leaving soft warmth in the grain jars and a curved highlight on the kettle'],
  ['projekt-fahrzeug', '1696 × 1668',
    'A shallow lean-to bicycle garage. Suspend one olive mountain bike on a real repair stand, parallel to the back wall. True wheel axes, thin steel spokes, sensible chain line and one small in-progress replacement cable guide on the bench. A spare tire, a closed toolbox, an ivory workshop lamp and a patch of ivy complete the shed.',
    'the workshop lamp, tracing the rims, sprocket and cable guide without illuminating the entire background'],
  ['projekt-buero', '1604 × 1464',
    'A tiny study with a bright four-pane window. A broad but low wooden monitor riser holds a single display reflecting a mountain horizon, beside a half-open laptop and a ceramic cup on a cork coaster. A curved chair, books with blank spines, a trailing pothos and a green swivel lamp give the space an individual scale.',
    'the swivel lamp, preserving the low ambient screen reflection and bringing out the cork and worn chair edge'],
  ['projekt-hobby', '1736 × 1480',
    'A recreation table under one loose strand of five small opal bulbs on a timber trestle. A six-string acoustic guitar leans against the stool. On the table an old camera on a low tripod faces a group of bright carved game pieces beside a cutting mat. One tiny red pawn sits on its side. A few brushes stand in a pot.',
    'the five opal bulbs only. Keep the guitar varnish warm and the red pawn distinct from its tiny cast shadow'],
  ['projekt-technik', '1796 × 1604',
    'An open bench demonstration of an olive cast-iron motor driving two exposed metal gears on a short shaft, all at rest and firmly bolted to a steel table. A blue-gray vise holds the matching bearing collar. Include an old green angle lamp, two blank analog dials, a copper oil can and folded lint-free cloth.',
    'the green task lamp and the low dial backlights. Keep the shaft polished rather than luminous'],
  ['projekt-deko', '1752 × 1436',
    'A low shelf of fluted ceramic and printed vases in clay, sage and warm bone. One scalloped cream lamp, a pine-wrapped parcel tied with muted green ribbon, two beeswax candles and a small arrangement of everlasting flowers wait on a bench. A narrow wooden casement catches reflected light from the left.',
    'the scalloped lamp and two candles. Describe the fine ridges of the shade with a mellow amber gradient'],
  ['projekt-modell', '1788 × 1696',
    'A small model maker’s bench. In the center is a hill village on a wooden plinth, with a dark red roof tile still held in tiny tweezers. A circular magnifier on an articulated lamp hovers over the hillside. A glazed cabinet with low shelf lighting holds three handmade model boats. Add a low stool, unmarked paint pots and one curled fern.',
    'the magnifier lamp and low cabinet light. Allow a narrow crescent of light inside the lens'],
  ['haus', '1692 × 1600',
    'A two-story Alpine timber house under construction, with a steep charcoal roof and an immaculate triangular glazed gable. Stone steps lead past a half-boarded front terrace. The right bay still exposes joinery and a simple scaffold. A square work lamp, a sawhorse and three neatly stickered planks sit under the eave. One green tree balances the left wall.',
    'the glazed gable room and work lamp under the eave. Keep the exposed wooden joints and scaffolding distinct'],
  ['vitrine', '1796 × 1704',
    'A small, round natural history collection in a timber alcove with an arched beam and glazed cupola. Open cabinets hold small mineral specimens and miniature architectural studies in fitted drawers. A single intricate ivory printed vessel stands on the center plinth under a dark metal pendant. Two worn steps lead past a simple bench.',
    'the central pendant, with a pinprick reflection in the faceted glass roof'],
  ['druckhuette', '1656 × 1344',
    'A compact printing hut with stone footings and a broad dark standing-seam roof. A glazed left wall throws soft bands of light over a dark enclosed printer and a compact bank of evenly wound filament reels. One nearly finished cream lamp diffuser rests on its bed. A thin warm shelf fixture sits behind the fascia, with a stool pulled close to the drawers.',
    'the shelf fixture inside the hut. Keep the diffuser visible through the door and separate each filament reel'],
  ['pergola', '1792 × 1696',
    'A generous vine-clad pergola shelters a potting bench with two terra-cotta bowls and a dark lantern. A pair of raised herb beds sits left of the stone path. A small circular limestone fountain on the right feeds a few clear ripples. One old olive tree leans over a curved garden seat with a single faded green cushion.',
    'the potting bench lantern. Let the falling thread of water carry the tiniest echo of its light'],
  ['holz', '1792 × 1736',
    'An open timber framing shed with a split-shake roof, oak joiner’s bench and a worn wooden smoothing plane resting on its side. Place neatly spaced backsaws and chisels at the rear, a short board with a half-cut dovetail and long pale shavings curling toward the front stool. A weathered lantern on the left post balances stacked ash planks on the right.',
    'the post lantern, with the strongest highlight along the curved shaving'],
  ['it', '1824 × 1740',
    'A glass-sided computer studio under a compact ribbed roof lantern. Two low matte monitors sit side by side above a pale keyboard and neatly clipped cable run. A small graphite tower, adjustable task light and a potted fern flank a comfortable chair. A clear rill enters a tiny koi-free pool by the right doorstep, reflecting a single window mullion.',
    'the task light and low monitor backlights, darkening the roof glazing and letting one reflection sit on the pool'],
  ['labor', '1740 × 1364',
    'A low electronics laboratory with a flat planted roof and a black antistatic mat. A bench oscilloscope carries a single sine trace next to a solder station with its iron safely docked. Two cream task lights, four precision pliers ordered by size and a chest of small unlabelled component drawers against a dark rear wall. Copper braid rests in a loose coil.',
    'the two task lights and dim oscilloscope trace. Carry just a small glint onto the docked iron'],
  ['spulen', '1544 × 1352',
    'An open larch spool store with a glass side bay, two straight rows of real FDM filament reels on steel axles and one translucent covered dryer on the table. Give each spool two thin circular flanges, a central hub and regular, close plastic windings. One marigold reel is nearly empty. Add a low stool, shelf light and handcart, with a narrow trickle down the right rock edge.',
    'the shelf light, making the windings read through the smoked dryer cover and preserving each reel color'],
  ['solar', '1796 × 1604',
    'A small larch energy pavilion with two blue-black photovoltaic panels flush to a south-facing pitched roof. Correct perspective on the cell grid, soft diffuse sky reflections. Two compact pale storage cabinets and a dark inverter with closed conduit sit under the overhang. A herb pot and a path lantern are shaded by an old pear tree on the left.',
    'the low path lantern. The solar panels and inverter remain unlit, with no added status light'],
  ['metall', '1800 × 1560',
    'A precise open metalworking bay with a shallow sloping roof and a steel-framed window. A heavy blue-gray vise holds a milled aluminum block on the front bench. The compact lathe at right is powered down, chuck empty. Six graduated spanners hang beneath a brown lamp. One curl of bright swarf lies beside the jaws on the oiled tabletop.',
    'the brown lamp, using restrained highlights on the facets of the milled block'],
  ['atelier', '1596 × 1660',
    'A design atelier with one full-height glass side, cool-black drawers and a broad open drawing desk. A pale printed right-angle study stands over tracing paper covered in arcs and construction lines. Parallel bars of a drafter, a line of pencils, two small carved geometric studies on the shelf and a low lampshade. A flowering vine trails along one roof edge.',
    'the desk lamp, revealing the translucency of the tracing paper'],
  ['observatorium', '1784 × 1660',
    'A tiny observatory with a convex ribbed glass dome, one compact telescope in its open doorway and an adjacent black weather mast with a cup sensor. A brass reading lamp sits on a low side table. A short hillside stream tumbles into a clear stone-lined pond on the right. Keep the highest weather cup fully inside the isolated silhouette.',
    'the hooded reading lamp inside the observatory. A pin of cool sky catches on the dome ribs and pond surface'],
  ['planung', '1772 × 1564',
    'A round planning terrace under a perfectly open circular timber arch with an inset amber light channel, unlit. Two simple stools and a desk holding folded sketches sit in the opening. A tiny glazed garden room stands left of a wide old tree and a reading bench. Three limestone steps approach through thyme and moss. The circle must stay circular.',
    'the single inset channel in the wooden arch and the garden room, keeping the circle fine and the center free of bloom'],
  ['garten-ring', '2048 × 1340',
    'A broad mountain terrace with a twisted shade tree and bench at left, a low timber cabin at right and a single slender, upright copper-edged ring in the open space between. An open larch worktable with a small oil lantern stands in the right foreground. Preserve the completely clear opening where the sky would show through the ring. Let one purple flower tuft touch the near rim.',
    'the cabin windows and table lantern, grazing the existing ring. Preserve the original cutout inside the circle exactly'],
  ['pavillon', '2048 × 1433',
    'A broad, open oak workshop pavilion with heavy mortise-and-tenon braces. To the left a glass greenhouse bay. To the right a single magnificent oak growing through a split in the paving. A clean white printed bracket on a low, broad assembly table catches the eye under a shallow pendant, with a low toolbox beneath and four stone steps on the front right.',
    'the pavilion pendant and the rear work light, leaving a warm soft rectangle across the oak tabletop'],
  ['rahmen', '1704 × 1676',
    'A freestanding oak photo board on two sturdy short legs, four corner pegs in a hand-planed larch surround. Keep this simple object dominant. Tiny buttercups, fern fronds and a single dark copper lantern at the base, left of the first leg. One wedge-shaped stone interrupts the grass on the front right.',
    'the lantern by the left post. Preserve the flat, quiet, unmarked wooden face with no bright hotspot',
    board],
  ['staffelei', '1760 × 1788',
    'A walnut easel on a short flagstone path holding one horizontal, plain wooden picture frame. Real pegged joints, corner wear and warm bevels. A slender birch to the left and a low hazel to the right flank it without ever crossing the opening. A storm lantern is set down at the foot of the left leg. Leave deliberate negative space above the frame.',
    'the storm lantern at the easel foot, tracing the lower bevel. Preserve all transparent holes and edges',
    easel],
];

function islandPair([name, crop, ...parts], kind) {
  const id = 'insel-' + name;
  const panel = kind === 'haupt' ? parts.shift() : undefined;
  const [subject, lamps, overlay] = parts;
  const [width, height] = crop.split(' × ').map(Number);
  const ratio = width / height > 1.2 ? '3:2' : '1:1';
  const waterfall = /^(art|bereich)-/.test(name);
  const panelRule = panel && (
    `Exactly one flat, empty warm-ivory opal glass name panel in a slender larch frame, inset in the natural front cliff immediately below the turf, perfectly square to the viewer. Keep the inner glass at left ${panel[0]}%, top ${panel[1]}%, width ${panel[2]}%, height ${panel[3]}% of the trimmed sprite. Uniform low-glare glass for later type. Set one small covered lamp above the frame. Leave plain rock below for an external hanging sign. No other plaques.`
  );
  const geometry = `The trimmed reference is ${crop} px. Keep that width-to-height proportion without stretching. All percentages refer to the tight object bounds, excluding padding.`;
  const day = paragraph(
    `Create one exceptional ${ratio} cutout photograph of a free-floating piece of an Austrian Alpine summit. Use the existing daytime cutout for silhouette, camera angle and registration. Let a believable fairy-tale world emerge from true scale materials. Keep one bold landmark legible at 132 pixels wide and reward a closer look with quiet signs of a working day.`,
    subject,
    panel
      ? 'The low, blunt underside is stratified warm limestone. Pale fresh breaks alternate with thin iron veins and dark drainage tracks. Above it, uneven golden-green mountain grass, bare slabs, a trampled gravel path, one patch of deep blue gentian and sparse pink alpine roses. A few tufts fold naturally over the edge.'
      : 'Use a distinct sculpted limestone underside following the original silhouette. Moss follows moist seams, with a few wild grasses folding over the edge. Keep small gaps between leaves and through open structures. No name panel, signage, labels or extra base.',
    waterfall && 'Let a narrow thread of real water break into fine drops, fading to zero opacity before the bottom margin. Keep the stream clear at the lip. No severed white jet or rectangular mist fringe.',
    'Photograph from a little above, roughly 15 degrees down, front-on, natural 55 mm perspective. Soft high light from upper left with broad luminous cloud bounce under the stone. Make the larch grain follow each joint, metal carry a few rubbed edges, and shadows meet every resting object. Restrained brass accents, clear local colors. All electric fixtures, lanterns and candles are physically present but unlit.',
    geometry, panelRule, overlay, clearSummit,
    'Isolate the whole object on real transparent alpha with a clear margin of at least 7% on all four sides. No cast shadow outside the silhouette, no fringe, painted transparency grid, sky, clouds, ground, fog, words, logos, people or animals. Deep optical focus, no tilt shift, no plastic toy sheen or oversharpening.'
  );
  const night = paragraph(
    `Relight only the supplied approved day master of the floating island in its identical ${ratio} canvas. Keep every object, camera pose, crop, scale, open gap, silhouette and alpha edge exactly registered. Preserve the supplied background pixel for pixel, including a white isolation matte if present. No new objects or lights.`,
    `At a clear mountain night, switch on ${lamps}. Use true warm 2700 K falloff from the existing sources. Keep the place welcoming and readable, with calm cool sky fill on the limestone. Preserve material colors and dark detail. No blue wash, purple cast, clipped glare, exterior bloom, words or marks.`,
    panel && 'The existing lamp above the blank name panel may also glow. Keep the glass empty, evenly lit and unmoved. Do not draw the wooden status sign.',
    waterfall && 'Retain the exact water path, droplet pattern and transparent fade at the bottom, changing reflected light alone.',
    overlay, clearSummit
  );
  return [
    { id, kind, phase: 'tag', reference: null, ratio, prompt: day },
    { id: id + '-nacht', kind, phase: 'nacht', reference: id, ratio, prompt: night },
  ];
}

// One mountain silhouette. The season's midday master is always the immediate
// parent of its six light/weather studies, never the preceding time of day.
const seasons = {
  herbst: 'Late October. Straw-colored fescue on sheltered ledges, a few copper larch stands below the gray cliffs and old snow lodged in the highest north-facing gullies.',
  fruehling: 'Late spring. Remnant snow recedes in broken tongues along the shaded chutes. A restrained yellow-green flush on the lower slopes and dark, wet limestone below each patch of melting snow.',
  sommer: 'High summer after a clear night. Deep spruce green and lighter meadow pockets on the lower flanks. Dry warm limestone on sunlit walls, with ice restricted to the highest shaded seams.',
  winter: 'Midwinter. Fine wind-carved snow on horizontal ledges and broad crest shoulders, occasional spindrift texture in the white, dark vertical cliff faces still sharply recognizable. Sparse forest almost lost in snow.',
};

const light = {
  mittag: 'Clear high midday. Quiet, naturally graduated blue, with fine ice-cloud filaments far above the ridge. Preserve fine three-dimensional folds in white clouds, softly blue shadows and chalky rock highlights.',
  daemmerung: 'Before sunrise. A pale apricot seam along the distant horizon, cold skylight barely separating overlapping ridges. Deep diffuse indigo overhead. Preserve texture in the still, pearly gray cloud inversion.',
  morgen: 'First morning light arrives from high outside the right edge, slightly skimming the ridge. Amber-lit right shoulders, long soft shadows falling left and a finely graduated warm edge on the mist. Keep open sky clean.',
  abend: 'Low honey-colored evening light from beyond the left edge. Copper edges on the west-facing rock, blue-gray depth in gullies, a slender rim of honey along the upper cloud folds. Preserve the luminous white of unlit cloud.',
  blau: 'Blue hour after sunset. A small trace of apricot persists at the extreme left horizon. Layer soft slate-blue peaks against muted violet air. The valley cloud still catches cool upper-sky light. Hold the center quiet.',
  nacht: 'Relight only for a clear, moonless Alpine night. Faint silver light from off-frame upper right reveals ridges against a deep ink sky. Preserve the folded structure of the inversion in low light. No moon, starscape, galaxy, city lights or aurora.',
  regen: 'A rain-loaded overcast suitable for fog as well. A silver-gray ceiling beyond the frame diffuses all shadows. Darken limestone faces as if wet, with a veil of air reducing distance contrast. No streaks, drops on glass or storm theatrics.',
};

function panorama(season, phase) {
  const id = `landschaft-wolken-${season}-${phase}`;
  const noon = phase === 'mittag';
  const base = noon && season === 'herbst';
  const reference = base ? null : `landschaft-wolken-${noon ? 'herbst' : season}-mittag`;
  const prompt = paragraph(
    base
      ? 'Make the master 16:9 photographic panorama above a continuous sea of Alpine clouds. Follow the three signature peaks and receding ridges of the existing autumn midday photograph. The level camera looks out from a high limestone overlook. Keep the peaks near the upper third, the distant saddles lighter and softer than the nearest crags. Several narrow bands of mist curl along the slopes. Let the nearer lookout rock sink below the frame, leaving the foreground open for the clouds.'
      : noon
        ? 'Change only the season in the supplied autumn midday master photograph. Fix the exact 16:9 canvas, camera, scale, silhouette of every summit, rock stratum, shadow direction and cloud contour. Update vegetation, rock moisture and surface snow only.'
        : 'Relight only this season’s supplied midday master panorama. Lock the 16:9 framing, camera position, perspective, rock silhouette, tree lines, seasonal snow and the position of every cloud fold. Change illumination, reflected color and atmospheric transmission only. No new landforms, weather fronts or objects.',
    seasons[season], light[phase],
    'Keep natural aerial perspective in three clearly separable planes of sky, distant ridges and cloud inversion. Deliver one seamless photograph. Retain low-detail space through the center, both upper corners and lower third. Allow a centered 2000 × 993 crop plus modest parallax clearance, with image continuing to all four edges. No islands, buildings, lettering, people, user interface, visible sun or moon, lens flare, artificial bokeh, vignette or exaggerated HDR.'
  );
  return { id, kind: 'himmel', phase, reference, ratio: '16:9', prompt };
}

const mobile = [
  ['start',
    'Look low across an Austrian alpine lake at dawn. A band of pale peach grazing the far snowy ridge, two overlapping spruce headlands, and a single ribbon of valley mist crossing the lake shore. Let the reversed summit dissolve softly in the first few ripples, then open into a great expanse of still blue-green water.',
    'Leave the distant snow silver under off-frame sky light, the two spruce silhouettes gently separated, the reflection a subdued gray-blue echo'],
  ['heute',
    'From the quiet east shore above the lake, look through a suspended bank of fine morning mist toward a softly sunlit ridge. A pale diagonal of cream light touches the right edge, interrupted by one low line of distant pines. The bright reflection diffuses into peaceful open water where appointments will sit.',
    'Render the suspended mist pearl gray, preserving a soft broken glimmer on the right and the unoccupied center'],
  ['projekte',
    'Frame the lake through three receding mountain folds, alternating left, right, then left. Deep pine, blue slate and smoky limestone distinguish each plane. A few old wooden pier boards at one side above the waterline suggest a point of departure. Keep the reflection broad with a long, soft-edged taper.',
    'Hold the three ridges distinctly apart in graphite, slate and distant steel, with a small silver edge on the old pier boards'],
  ['innen',
    'A secluded cove seen from a high shore. Two distant limestone shoulders appear at the outer edges of a soft lake reflection, leaving the center as clear, calm sky reflected in water. A pale bank of reflected clouds brushes the lower margin. A single beech leaf with narrow concentric ripples near the upper right lends scale.',
    'The beech leaf becomes a quiet ocher speck. Keep the soft cloud rim dim and the middle open for the separate project island'],
  ['druck',
    'Look almost vertically through clean lake water over a few warm slabs of old limestone. Parallel ripples of fine sand give a subtle sense of stacked layers. Gentle refracted daylight from the left trembles over the first two stones. Deeper, cooler water softens the lines smoothly until they disappear.',
    'Turn the fine sand ridges and the existing refracted patterns into low silver traces. Keep the submerged slabs pleasantly visible and the deep water quiet'],
  ['material',
    'Look down into transparent shallows at a handful of naturally rounded river pebbles. Muted brick red, ivory quartz, warm ocher and one serpentine green stone make a restrained palette, with natural seams, not paint. Thin wavelets cross them in the top quarter, fading into blue-green lake depth below.',
    'Keep the stone colors barely distinguishable through cool water, letting one quartz edge carry a smooth pearly glint'],
  ['wetter',
    'A wide opening over the lake. Across the upper lake shore a single smooth, distant bank of weather rolls toward a hazy headland, with an opening of clear high sky beyond. Its broad reflection stretches into mist blue. Free space above and below, no picture of a forecast, no dramatic storm.',
    'Let the cloud front read as a low softly silver edge against midnight blue, with the same velvety reflection in the lake'],
  ['archiv',
    'At the oldest stretch of the lake shore, frame a mossed stone step and one low larch bough from the side. The last warm light travels along the still water in sparse reflections the color of rubbed brass. A thin band of far shore dissolves into haze. Preserve a clear plane of water below.',
    'Darken the larch and moss to quiet green-black, retaining only a muted bronze undertone in the existing near-shore reflections'],
];

function mobilePair([name, subject, nightCue]) {
  const id = 'seite-' + name;
  const framing = 'Vertical 9:16 master. Allow the outer 14% on each side to be trimmed for a narrow 390 × 844 phone or a 1290 × 2943 export. Place the main accent just off center between 12% and 25% of image height. Keep the header edge, middle and lower two thirds open and low in contrast. Image fills every edge. No lettering, buildings, islands, people, overlays, artificial dark gradients or visible celestial disc.';
  const tag = paragraph(
    'Photograph a quiet detail from the same real Alpine lake, a portrait background behind clear glass. Natural water refraction and restrained, finely graded color. Give the scene a hint of an old mountain tale through light alone. Preserve soft tonal separation with no synthetic blur.',
    subject, framing
  );
  const nacht = paragraph(
    'Relight only the supplied approved daytime photograph for a tranquil Alpine night. Lock every pixel of the composition, crop, lens, waterline, ripple shape and reflection geometry. Change luminosity and color temperature only. No added lights, stars, moon or new objects.',
    nightCue + '. Preserve shadow detail, avoiding crushed blacks and any tinted overlay.',
    framing
  );
  return [
    { id, kind: 'handy', phase: 'tag', reference: null, ratio: '9:16', prompt: tag },
    { id: id + '-nacht', kind: 'handy', phase: 'nacht', reference: id, ratio: '9:16', prompt: nacht },
  ];
}

// First nine studies from the production plan, then independent families.
// Every reference is available before its first use.
const skies = Object.keys(seasons).flatMap(season => Object.keys(light).map(phase => panorama(season, phase)));
const pilot = ['landschaft-wolken-herbst-mittag', 'landschaft-wolken-herbst-abend', 'landschaft-wolken-herbst-nacht'];
export const motive = [
  ...islandPair(main[0], 'haupt'),
  ...islandPair(projects[0], 'projekt'),
  ...skies.filter(sky => pilot.includes(sky.id)),
  ...mobilePair(mobile[0]),
  ...main.slice(1).flatMap(item => islandPair(item, 'haupt')),
  ...skies.filter(sky => !pilot.includes(sky.id)),
  ...mobile.slice(1).flatMap(mobilePair),
  ...projects.slice(1).flatMap(item => islandPair(item, 'projekt')),
];
