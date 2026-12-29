(() => {
    /* =========================================================
       设置面板：齿轮开合 — v3.3.24
       ---------------------------------------------------------
       v3.3.9 把中英文切换收进设置面板时只改了界面，漏掉了开合逻辑：
       面板的 hidden 属性永远不会被移除，齿轮按钮点不动，
       整个语言切换在生产环境不可达。这里补回开合行为。
       ========================================================= */
    const settingsToggle = document.getElementById('settings-toggle');
    const settingsPanel = document.getElementById('settings-panel');

    const setPanelOpen = open => {
      if (!settingsPanel || !settingsToggle) return;
      settingsPanel.hidden = !open;
      settingsToggle.setAttribute('aria-expanded', String(open));
      if (open) window.siteNav?.open('settings', () => setPanelOpen(false));
      else window.siteNav?.close('settings');
    };

    if (settingsToggle && settingsPanel) {
      settingsToggle.addEventListener('click', event => {
        event.stopPropagation();
        setPanelOpen(settingsPanel.hidden);
      });
      document.addEventListener('click', event => {
        if (settingsPanel.hidden) return;
        if (settingsPanel.contains(event.target) || settingsToggle.contains(event.target)) return;
        setPanelOpen(false);
      });
      document.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || settingsPanel.hidden) return;
        setPanelOpen(false);
        settingsToggle.focus();
      });
    }

    /* =========================================================
       中英文切换 — v3.3.24
       ---------------------------------------------------------
       旧实现用「选择器@属性」的扁平表：选择器一旦撞车就会互相覆盖
       （两个不同的标题命中同一个元素，
        英文态下「开发者与贡献者」被写成 "Explore more"，
        而真正的「延伸体验」标题没人翻译）；
       中英文案还各存一份硬编码数组，页面一改就漏译
       （第三个视觉版本「环形世界版」的标签因此变成空白）。
       现在统一为：中文一律从 DOM 读取，英文按稳定 key 查表。
       ========================================================= */
    const button = document.getElementById('language-toggle');
    if (!button) return;

    const strings = {
      'nav.contributors': 'Contributors',
      'nav.settings': 'Settings',
      'layout.toggle.two': 'Add one column',
      'layout.toggle.auto': 'Restore default columns',
      'nav.language': 'Switch language',
      'account.entry': 'Sign in / Sign up',
      'account.signout': 'Sign out',
      'settings.title': 'Settings',
      'mario.home': 'Home',
      'mario.compass': 'Compass',
      'mario.bookmarks': 'Bookmarks',
      'search.placeholder': 'Search works…',
      'search.label': 'Search works',
      'empty.title': 'Nothing here',
      'search.found': 'Found {n} works',
      'search.none': 'No matching works found',
      'empty.noWorks': 'No works added yet',
      'empty.noMatch': 'No matching works found',
      'empty.bookmarkEmpty': 'You have not bookmarked any work yet',
      'empty.bookmarkNoMatch': 'No matching works in this folder',
      'empty.folderEmpty': 'This folder is empty — bookmark works to fill it.',
      'empty.folderNoMatch': 'No matching folders',
      'bookmarks.title': 'Bookmarks',
      'folders.new': 'New folder',
      'folders.back': 'Back to folders',
      'folders.rename': 'Rename folder',
      'folders.delete': 'Delete folder',
      'folders.count': '{n} works',
      'folders.empty': 'No folders yet — tap “New folder” to start sorting your favourites.',
      'folders.picker.title': 'Save to folder',
      'folders.picker.new': 'New folder name',
      'folders.picker.add': 'Add',
      'folders.picker.close': 'Close',
      'folders.remove': 'Remove from folder',
      'bookmark.remove': 'Remove',
      'card.daylight': 'Pixel Daylight Switch',
      'card.orbit': 'Pixel Orbit',
      'card.chrome-cube': 'Chrome Cube',
      'card.marimba': 'Marimba',
      'card.marimba.aria': 'Open Marimba details',
      'detail.marimba': 'Marimba',
      'detail.marimba.description': 'An interactive sound-and-visual instrument. Touch or slide across the keys to turn notes into flowing ribbons of light.',
      'card.siri-glass': 'Siri Glass',
      'card.siri-glass.aria': 'Open Siri Glass details',
      'detail.siri-glass': 'Siri Glass',
      'detail.siri-glass.description': 'Tap the capsule at the top and it grows the way Apple\'s Dynamic Island actually does: a pure-black capsule opens into a card, with width, height and corner radius each driven by their own under-damped spring - it overshoots slightly and settles. The Siri orb lights up on the left, the title and the five waveform bars stagger in, and tapping the lower half drops it into the thinking state. 2.5.0 is a DOM and four-spring rebuild; the 2.2.0 liquid-glass bubble (WebGL2 refraction and nine-wavelength dispersion), the 2.3.0 optical study and the 2.4.0 parameter study stay switchable under versions.',
      'card.thorn-switch': 'Thorn Rose',
      'card.thorn-switch.aria': 'Open Thorn Rose details',
      'detail.thorn-switch': 'Thorn Rose',
      'detail.thorn-switch.description': 'A dark botanical switch woven from roses and thorned vines. Each toggle advances the bloom toward decay: petals fall, thorns strike the soil, and the ground keeps the marks.',
      'card.pixel-music-box': 'Pixel Music Box',
      'card.pixel-music-box.aria': 'Open Pixel Music Box details',
      'card.pixel-water-tracker': 'Pixel Water Tracker',
      'card.pixel-water-tracker.aria': 'Open Pixel Water Tracker details',
      'detail.pixel-music-box': 'Pixel Music Box',
      'detail.pixel-music-box.description': 'A pixel-art paper-strip music box. Punch holes in the strip and it walks under the comb one step at a time, where eight tines drop into the holes and ring. One loop is 16 steps on a C major pentatonic scale, so no pattern sounds wrong; the sound is synthesised in the browser, with no audio files.',
      'detail.pixel-water-tracker': 'Pixel Water Tracker',
      'detail.pixel-water-tracker.description': 'A yellow card where the water rises one pixel at a time. The readout is cut by the waterline: the half above the water stays deep navy, the half below turns into the card’s own yellow. The water is drawn on a 120×120 logical pixel grid and scaled up in whole steps, so the surface, the dither and the splashes all stay on the grid. One glass is 250 ml, the goal is 2 L, and the count is stored locally and resets every day.',
      'card.flower-numbers': 'Flower Numbers',
      'card.flower-numbers.aria': 'Open Flower Numbers details',
      'detail.flower-numbers': 'Flower Numbers',
      'detail.flower-numbers.description': 'A number spelled out with flowers on a lawn. The strokes of the digit are sampled into points and every flower takes one of them; the petals are drawn at runtime, and the 2.0 edition gives every kind four gradient variants plus a layer of leaves. When the number changes the flowers do not jump — they take off from the bottom up and fly along an arc into their new place. There is a flower clock as well.',
      'flower.version.v1': '1.0 Original',
      'flower.version.v2': '2.0 Gradient petals',
      'card.roman-columns': 'Roman Columns',
      'card.roman-columns.aria': 'Open Roman Columns details',
      'detail.roman-columns': 'Roman Columns',
      'detail.roman-columns.description': 'Roman columns modelled in code — there is not a single model file. The shaft carries 24 round flutes with entasis, the base is turned from a profile, the acanthus leaves and volutes of the capital are parametric surfaces, and the marble veins come from value noise injected into the shader. Four editions grow from a single Corinthian column into a three-column court: the Corinthian column, a gilded Solomonic vine column, and a spiral column carved with human figures.',
      'columns.version.v1': '1.0 Corinthian',
      'columns.version.v2': '2.0 Corinthian & Solomonic',
      'columns.version.v3': '3.0 Three-column court · Sky column',
      'columns.version.v4': '4.0 Three-column court · Relief column',
      'card.jungle-rally': 'Jungle Rally · In-Cockpit',
      'card.jungle-rally.aria': 'Open Jungle Rally details',
      'detail.jungle-rally': 'Jungle Rally · In-Cockpit',
      'detail.jungle-rally.description': 'The cockpit of a rainy forest rally. The raindrops on the windshield are drawn by a full-screen shader over a render target, and the film the wiper pushes aside lives in the same layer. The steering wheel, the switch panel, the gloved hands and the helmeted driver are all in frame. The 2.0 edition can actually be driven: a countdown start, six gears, and an engine note synthesised from four-cylinder firing pulses run through an exhaust resonance model, while the co-driver calls the corners.',
      'rally.version.v1': '1.0 Cockpit view',
      'rally.version.v2': '2.0 Drivable race',
      'rally.version.v3': '3.0 AAA build',
      'card.pixel-radio': 'Pixel Radio',
      'card.pixel-radio.aria': 'Open Pixel Radio details',
      'detail.pixel-radio': 'Pixel Radio',
      'detail.pixel-radio.description': 'A pixel radio drawn in code. Turn the tuning dial between 86 and 110 MHz and five stations come and go, each with its own picture and its own set of oscillators: a setting sun over moving water, a skyline with lit windows, an oscilloscope that follows the sound, a radar sweep, aurora curtains hanging from the top. Between stations there is nothing but pixel snow. The sound is synthesised live; there is not a single audio file.',
      'card.valley-year': 'A Year in the Valley',
      'card.valley-year.aria': 'Open A Year in the Valley details',
      'detail.valley-year': 'A Year in the Valley',
      'detail.valley-year.description': 'A pixel valley that lives through a whole year. Day and night flow continuously, every season has its own terrain and palette, and the weather runs from clear through rain, snow and fog to thunder. At night the windows, the sky lanterns and the fireflies really light the valley. Click the sky to launch a lantern, the bank to plant a tree, the water to ripple it. Everything is generated in code; no image, font or audio file is loaded.',
      'card.magnetic-switch': 'Magnetic Switch',
      'card.magnetic-switch.aria': 'Open Magnetic Switch details',
      'detail.magnetic-switch': 'Magnetic Switch',
      'detail.magnetic-switch.description': 'Six blocks of iron that pull each other together. 2.0 is cold metal: 18 magnetic charges sit in a 3x3x2 lattice and attract each other with a Coulomb-like law, but the magnetic force is only 5-8 N against 25 N of weight, so you have to drag two blocks together yourself before they latch on. The 3.0 jelly edition keeps the identical charge model and replaces only the rendering and the deformation layer: the blocks turn translucent and soft, the contact dimples into a crater, and it slowly swells back to shape.',
      'magnet.version.v1': '2.0 Metal',
      'magnet.version.v2': '3.0 Jelly',
      'card.whale-tail': 'Whale Tail',
      'card.whale-tail.aria': 'Open Whale Tail details',
      'detail.whale-tail': 'Whale Tail',
      'detail.whale-tail.description': 'The big fat fish keeps only its tail. The blue whale in the official DeepSeek mark is cut out as it is: the whole fish is rendered on a 2048x2048 offscreen canvas, rotated into the tail axis, and the fluke is taken with a clipping polygon. The cut is a real intersection found by sampling 1200 points at startup, not a guess. The fluke drifts in deep water with a Fresnel rim, in the brand blue #4D6BFE.',
      'card.water-drop': 'Water Drop',
      'card.water-drop.aria': 'Open Water Drop details',
      'detail.water-drop': 'Water Drop',
      'detail.water-drop.description': 'One drop of water in front of a black field of white wireframe grid. The refraction is real: the grid is bent exactly where the light passes through the drop, colour fringes run along the edge, and the caustic on the floor keeps moving with the drop. The drop is a signed distance field - a sphere smoothly blended into a round cone, so it is round below and pointed above - ray marched for the surface normal, then Snell\'s law folds the view ray into the grid behind it. The red, green and blue channels refract at three slightly different indices of refraction, and that is where the colour fringe comes from. Everything is generated in code; no image, font or audio file is loaded.',
      'card.stone-steps': 'Stone Steps & White Flowers',
      'card.stone-steps.aria': 'Open Stone Steps & White Flowers details',
      'detail.stone-steps': 'Stone Steps & White Flowers',
      'detail.stone-steps.description': 'Stone steps, moss, and a cluster of white flowers opening in the cracks. The stones are rounded boxes carved by noise, and no two of them are alike; the flowers, leaves, grass, moss, pollen and debris are all generated in code, with no image, font or external resource loaded. The 2.0 photoreal edition adds environment light, dew, six random petal shapes, bump maps and high-frequency textures, plus a touch of dispersion. Press and drag across the picture and the flowers are pushed gently aside; let go and they slowly spring back.',
      'steps.version.v1': '1.0 Base',
      'steps.version.v2': '2.0 Photoreal',
      'flower.version.v3': '3.0 Original',
      'flower.version.v4': '4.0 Bloom',
      'card.flower-bottle': 'Flower in a Bottle',
      'card.flower-bottle.aria': 'Open Flower in a Bottle details',
      'detail.flower-bottle': 'Flower in a Bottle',
      'detail.flower-bottle.description': 'A glass bottle on a wooden table, the water inside it, and a single white anemone in the neck. The whole still life is one fragment shader: a ray is cast per pixel and marched to the surfaces, glass and water bend it twice at their refractive indices, and a Halton-jittered sequence accumulates frame after frame until, with the image at rest, it settles into something photographic. No image, model, font or external script is loaded. 4.0 adds a growth timeline that takes nine seconds to grow the flower out of the bubble in the neck; 3.0 is the original that starts converging the moment it opens.',
      'card.dream-crossroad': 'Tavern 1888',
      'card.cloud-ridge-descent':'クラウド・リッジ降下','card.cloud-ridge-descent.aria':'クラウド・リッジ降下の詳細を開く','detail.cloud-ridge-descent':'クラウド・リッジ降下','detail.cloud-ridge-descent.description':'黄金时刻の無限 downhill スキー。稜線、雪原、雲海、空、光はすべてコードで生成しています。大気散射の空、GGX の雪面ハイライト、プレイヤーについて動くシャドウマップ、HDR のブルームと光芒。稜線は数百メートルごとに崖になり、50-70メートル・約3秒的空中で飛べます。空中の姿勢で着地が決まり、平らに着地すればコンボは伸び、傾きすぎれば転落します。ボタンはありません。画面を上下にスワイプして姿勢を操作し、横にスワイプしてカーヴし、指を離せば中立に戻ります。デスクトップでは矢印キーと同じです。高さ場は JavaScript と GLSL に二重に置き、GPU の読み戻しで点ごとに突き合わせて，所以你乗り的土地と見える土地がずれることはありません。','tag.snow':'雪原',
      'card.dream-crossroad.aria': 'Open Tavern 1888 details',
      'detail.dream-crossroad': 'Tavern 1888',
      'detail.dream-crossroad.description': 'The public bar of a working-class tavern in Whitechapel, 1888, built in Godot 4.8 and exported to WebGL2. You walk in first person: on entry you are free to walk, and the top right button starts a slow tour of its own through the door, the bar counter, the fireplace and the window and back round, pausing to look around at each stop. You can take over at any moment - thumbstick on the left half of the screen, drag on the right half to turn, WASD and the mouse on a computer - switch between tour and free walk in the top right, or start the walk again from the bottom right.',
      'card.cloud-ridge-descent': 'Cloud Ridge Descent',
      'card.blade-flash': 'Blade Flash',
      'card.blade-flash.aria': 'Open Blade Flash details',
      'detail.blade-flash': 'Blade Flash',
      'detail.blade-flash.description': 'Swipe across the screen, or draw with the mouse, and a moon-shaped slash of blue-white light cuts through the dark: spray flies, the ground lights up, and letting go throws a heavier blow along the same trail. The 2.0 edition hides an easter egg - draw a letter G quickly and the picture freezes, cracks, tears the space open into deep space and snaps shut again. The 3.0 edition rewrites the blade from scratch: edge, core and body in three layers, speed driving the colour shift, and every hit bursts into star-shaped shafts and a directional shock ring.',
      'blade.version.v1': '1.0 Clean',
      'blade.version.v2': '2.0 Easter egg',
      'blade.version.v3': '3.0 Full render',
      'card.coldfire': 'Cold Kindling',
      'card.coldfire.aria': 'Open Cold Kindling details',
      'detail.coldfire': 'Cold Kindling',
      'detail.coldfire.description': 'A white flower made of code floats in the dark: 18 petals in four whorls, 88 stamens, a seed-head centre and a receptacle, all generated at runtime - no texture, no model file. A 23-second cycle: petal after petal is peeled off the flower - some fly far out, some burn right where they hang, and one flies straight at the viewer and burns open in the middle so the flower shows through the hole. The burning front eats in from the tip and one side edge, charring black first, then burning through into holes and breaking into cold-blue embers, cold flames and smoke; once the flower is burnt empty it blooms again. Sweep the pointer to push the embers, tap to ignite the nearest petal; there is no button and no text on the page.',
      'card.chernobyl-corridor': 'Chernobyl Corridor',
      'card.chernobyl-corridor.aria': 'Open Chernobyl Corridor details',
      'detail.chernobyl-corridor': 'Chernobyl Corridor',
      'detail.chernobyl-corridor.description': 'A walk down an abandoned concrete corridor, seen from inside it. Sunlight comes in through a broken window at an angle and lights the dust hanging in the air; drag to look around, and use the buttons or the dial at the bottom to walk. The corridor, the walls, the window light and the floor are all computed by the shader - no model file is loaded. The 3.0 edition adds day and night: at night you hold a torch, its cone follows your gaze, fades with distance and throws a hard edge across the walls.',
      'corridor.version.v1': '1.0 Base',
      'corridor.version.v2': '2.0 Photo level',
      'corridor.version.v3': '3.0 Photo level 2',
      'card.cloud-ridge-descent.aria': 'Open Cloud Ridge Descent details',
      'detail.cloud-ridge-descent': 'Cloud Ridge Descent',
      'detail.cloud-ridge-descent.description': 'An endless downhill ski run on a procedural alpine ridge at golden hour. The ridge, the snow, the cloud sea, the sky and the light are all generated in code: atmospheric scattering, GGX snow specular, a shadow map that follows the skier, HDR bloom and god rays. The spine breaks into cliffs every few hundred metres, so you fly for 50-70 m and about three seconds - how you pitch yourself in the air decides the landing, flat keeps the combo climbing, sideways crashes you. No buttons: slide up and down on the screen to pitch, slide sideways to carve, release to centre. Arrow keys mirror the gestures on desktop. The height field exists once in JavaScript and once in GLSL and the two are compared point by point with a GPU read-back, so the surface you ride and the surface you see can never drift apart.',
      'tag.snow': 'Snowfield',
      'tag.still-life': 'Still life',
      'tag.first-person': 'First person',
      'section.controls': 'Controls',
      'tag.sculpture': 'Sculpture',
      'tag.procedural': 'Procedural',
      'tag.rain': 'Rain',
      'tag.driving': 'Driving',
      'tag.music': 'Music',
      'tag.hydration': 'Hydration',
      'chrome.v4': 'V4 · Current',
      'chrome.v3': 'V3 · Earlier',
      'pds.scene.countryside': 'Countryside',
      'pds.scene.japanese': 'Japanese street',
      'pds.scene.apartment': 'Modern apartment',
      'pds.scene.seaside': 'Seaside lighthouse',
      'pds.scene.mountain': 'Mountain cabin',
      'card.chrome-cube.aria': 'Open Chrome Cube details',
      'detail.chrome-cube': 'Chrome Cube',
      'detail.chrome-cube.description': 'A real-time reflective cube study built with Three.js. Explore studio lighting and chrome reflections in the current V4 version, with V3 preserved as an earlier iteration.',

      'card.globe': 'Contributors Globe','card.corridor': 'The Bookmark Hall','card.navigation': 'Navigation Interaction System','card.pressure':'FOLD Origami Switch',
      'card.globe.aria': 'Open Contributors Globe details','card.corridor.aria': 'Open Bookmark Hall details','card.navigation.aria': 'Open Navigation Interaction System details','card.pressure.aria':'Open FOLD origami switch details',
      'detail.globe': 'Contributors Globe','detail.corridor': 'The Bookmark Hall','detail.navigation': 'Navigation Interaction System','detail.pressure':'FOLD',
      'detail.pressure.description':'カプセル型スイッチの中に、小さな折り紙の構造を収めました。スライドに合わせて四枚の紙面が開き、立体的な幾何形状へと変化します。',
      'detail.globe.description': 'Bring open-source contributors onto an explorable globe. Rotate the planet, inspect flags and avatars, search for authors, and open their work directly from each profile. It turns collaboration hidden in a code repository into a world you can explore.',
      'detail.corridor.description': 'Turn a flat bookmark list into a space you can walk through. The hall is rendered in real time with a Canvas 2D ray caster; saved works become framed pictures along the walls. Follow the golden line, stop in front of a work, and open the original live experience.',
      'detail.navigation.description': 'A three-part navigation system built from pixel-like blocks: Home, Compass and Bookmarks. These are more than icons: each has a clear state, tactile feedback, view transitions and navigation history.',
      'detail.pressure.description':'A tiny origami structure inside a capsule switch. Slide it across the track and watch four folded paper facets open into a faceted form, then settle with a crisp, tactile return.',
      'feature.globe.title': 'Explore the globe',
      'feature.globe.description': 'Rotate and explore the globe, inspect contributor markers and profiles, search for authors, and switch between day and night. The embed starts with an empty data set and hides the submission entry by default.',
      'feature.corridor.title': 'Spatial experience',
      'feature.corridor.description': 'Move through the hall and browse framed works along the walls. The host page supplies the bookmark data; the component does not read visitors’ accounts or local storage.',
      'feature.navigation.title': 'Interaction samples','feature.pressure.title':'A structure that unfolds','feature.pressure.description':'The capsule stays still while the paper object changes shape. Four hinged facets shift from a compact folded form into an open geometric figure as the slider travels; the motion is driven by the slider position, not a prerecorded effect.',
      'feature.navigation.description': 'Explore 24 pixel-style button samples. Each control supports pointer and keyboard interaction; clicks emit a selection event without taking over your site’s routing.',
      'tag.interaction': 'Interaction','tag.visualization': 'Data visualization','tag.spatial': 'Spatial interaction','tag.pixelart': 'Procedural pixel art','tag.interface': 'Interface design','tag.micro': 'Micro-interactions',
      'action.open.globe': 'Explore the globe in Compass','action.open.corridor': 'Enter the Bookmark Hall','action.open.home': 'Return to Home and view navigation',

      'card.daylight.aria': 'Open Pixel Daylight Switch details',
      'card.orbit.aria': 'Open Pixel Orbit details',
      'tag.pixel': 'Pixel art',
      'detail.daylight': 'Pixel Daylight Switch',
      'detail.orbit': 'Pixel Orbit',
      'detail.daylight.description': 'A miniature pixel world inside a refractive glass switch. Move the switch to transition naturally from day through dusk into night. The seaside lighthouse is one of its interactive scenes.',
      'detail.orbit.description': 'A tiny pixel world that changes with time. Drag the ring or adjust the time to watch the sky, sun, moon, clouds and house lights shift from morning to midnight.',
      'project.link': 'View project',
      'feature.daylight.scale.title': 'The Scale of a Switch',
      'feature.daylight.scale.p1': 'I wanted to keep the direct, unmistakable feel of a physical switch while letting it carry something softer. The square border provides order, the flowing light provides mood; the two together give this piece its character.',
      'feature.daylight.scale.p2': 'It suits a quick look and it suits repeated use: every flick is a small journey from day to night.',
      'feature.daylight.time.title': 'Turning Time',
      'feature.daylight.time.p1': 'This is not a button that only switches on and off. It turns time into a process you can touch: day, dusk and night stop being three separate states and become one graded, atmospheric shift of light.',
      'feature.daylight.time.p2': 'The scene is not a backdrop but the carrier of the change. The same point in time feels different in a different space.',
      'feature.orbit.composition.title': 'More Than One Composition',
      'feature.orbit.composition.p1': 'The planet edition stresses the spherical feel of a whole world, the countryside edition pulls the view back to a familiar everyday scale, and the ring-world edition turns the orbit itself into the main subject.',
      'feature.orbit.composition.p2': 'The editions are not simple skins. Each one answers the same question with a different composition: how can a change in time be made visible?',
      'feature.orbit.motion.title': 'Setting the World in Motion',
      'feature.orbit.motion.p1': 'The pixel ring turns time into an orbit you can actually operate. What it cares about is not a simple day-and-night switch, but how a world keeps changing over time: the colour of the sky, the position of the sun and moon, and the brightness of the window lights.',
      'feature.orbit.motion.p2': 'The ring is both the scale of time and the organising principle of the scene. It gives abstract time a place, a direction and a distance.',
      'feature.globe.place.title': 'Giving Data a Location',
      'feature.globe.place.p1': 'A place on the map stops data from being just another column. The globe shows the overall relationships, the markers provide the way in, and the profiles fill in the details: read the distribution from afar, then move closer to meet the individuals.',
      'feature.globe.place.p2': 'This piece is meant to be explored slowly rather than read in one go.',
      'feature.globe.names.title': 'From Names to a World',
      'feature.globe.names.p1': 'A repository records collaboration, but it rarely shows the spatial relationships between the people involved. The contributors globe turns that information into markers on a globe, so every exploration becomes a discovery.',
      'feature.globe.names.p2': 'It is a rotatable geographic canvas and also a way of looking at an open-source community. Drag the globe to change your view, find a marker, select it to read the contributor\'s profile, then follow the profile card to the related work.',
      'feature.corridor.roam.title': 'Bookmarks Can Be Walked',
      'feature.corridor.roam.p1': 'The hall turns a flat list into a space with direction and distance. Distant frames catch your eye, and the closer you get the more they invite you in, so browsing picks up a rhythm.',
      'feature.corridor.roam.p2': 'It is not meant to replace every list, but to offer bookmarks another way of being opened — one with more space.',
      'feature.corridor.archive.title': 'Walking Into the Archive',
      'feature.corridor.archive.p1': 'The bookmark hall tries to change how a traditional list of bookmarks is read. It puts the entries into an explorable space, where moving and looking reveal the content instead of scrolling endlessly through a stack of cards.',
      'feature.corridor.archive.p2': 'The space itself becomes the index, and each frame is a way into a piece of work. The hall only shows data the host page hands it; it never reads a visitor\'s account or local bookmarks.',
      'feature.navigation.character.title': 'Giving Buttons a Personality',
      'feature.navigation.character.p1': 'A button is more than a container for an icon. The shift on press, the rhythm of the rebound and the feedback after the trigger all change how the interface feels.',
      'feature.navigation.character.p2': 'This system uses 24 pixel buttons as samples to explore their press animations and state changes separately. Each button can carry its own timing, and they can also be combined and linked.',
      'gallery.scenes': 'Scenes',
      'gallery.versions': 'Visual versions',
      'compare.title': 'Scene compare',
      'compare.hint': 'Tap the frame to pick which view the scene picker changes — the artwork itself stays interactive.',
      'compare.selected': 'Selected',
      'compare.selectMain': 'Select main view',
      'compare.selectSub': 'Select compare view',
      'compare.toggle': 'Version compare',
      'contributors.title': 'View developer',
      'compass.view.title': 'Compass',
      'compass.view.note': 'Unfolding the globe…',
      'globe.view.title': 'Contributors Globe',
      'globe.loading': 'Unfolding the globe…',
      'globe.night': 'Night view',
      'globe.day': 'Day view',
      'globe.cta': '＋ Add my flag',
      'globe.cta.title': 'Submit on GitHub and I will plant your flag',
      'globe.search.placeholder': 'Search authors…',
      'globe.stats': 'By {count} authors from {countries} countries',
      'globe.empty': 'No contributors yet — plant the first flag',
      'globe.nowebgl': 'This device has no WebGL — here is the list instead.',
      'globe.error': "The globe didn't load: {msg}",
      'globe.network': 'network error',
      'globe.retry': 'Retry',
      'globe.close': 'Close',
      'globe.work': 'View work · {title}',
      'embed.title': 'Embed in your page',
      'embed.note': 'Copy the snippet below and the artwork shows up on your page. The styles stay inside its own container and never touch your layout.',
      'embed.note.daylight': 'The artwork appears right above this script. Change data-scene to countryside / japanese-street / apartment / seaside / mountain-cabin for other scenes.',
      'embed.note.orbit': 'data-scene picks countryside, planet or world; data-composition picks art (the sunken home-preview crop) or full (the complete ring).',
      'embed.note.globe': 'The submission entry is disabled in this snippet. To show your own contributors, point data-contributors-src to an HTTPS JSON file you host.',
      'embed.note.corridor': 'Call setItems() with your own bookmark array. Replace the example title and URL; the component does not read visitors’ bookmarks.',
      'embed.note.navigation': 'This loads all 24 samples. Use data-sample="7" for one button or data-samples="0,2,7,14" for a selection.','embed.note.pressure':'A tactile origami switch with a capsule rail and unfolding paper facets. Use the isolated iframe loader or the custom element directly.',
      'embed.copy': 'Copy',
      'embed.copied': 'Copied',
      'explore.title': 'Explore more',
      'orbit.version.planet': 'Planet',
      'orbit.version.countryside': 'Countryside',
      'orbit.version.world': 'Ring world',
      'orbit.note.planet': 'Spherical terrain · Day-night orbit',
      'orbit.note.countryside': 'Country cottage · Day-night cycle',
      'orbit.note.world': '168 px · Day-night dial',
      'scene.countryside': 'Country cottage',
      'scene.japanese-street': 'Japanese street',
      'scene.apartment': 'Modern apartment',
      'scene.seaside': 'Seaside lighthouse',
      'scene.mountain-cabin': 'Mountain cabin',
      'action.bookmark': 'Bookmark work',
      'action.expand': 'Expand artwork area',
      'action.restore': 'Return to work details',
      'action.close': 'Close work details',
      'bookmarks.eyebrow': 'YOUR PERSONAL COLLECTION',
      'bookmarks.title.main': 'Keep what you love,',
      'bookmarks.title.accent': 'close at hand.',
      'bookmarks.note': 'Keep the work you love close. Create folders and organise the things you want to revisit.',
      'action.open': 'Open work',
      'action.source': 'View source',
      'action.prompt': 'Copy prompt',
      'action.submit': 'Submit work',
      'detail.updated': 'Latest version updated',
      'nav.prev': 'Previous',
      'nav.next': 'Next',
      'sort.label': 'Sort',
      'sort.updated.desc': 'Newest first',
      'sort.updated.asc': 'Oldest first',
      'sort.size.desc': 'Most code',
      'sort.size.asc': 'Least code',
      'section.versions': 'Versions',
      'card.red': 'Red',
      'card.red.aria': 'Open Red details',
      'detail.red': 'Red',
      'detail.red.description': 'A minimal visual experiment whose subject is pure black: no texture, gradient, animation or controls — the canvas is painted solid black by the work itself. The absence of change is the statement.',
      'detail.liquid': 'Liquid Mercury Toggle',
      'detail.liquid.description': 'A mercury switch you can flick: the spring-driven body, metaball surface, splashes and return flow are computed in real time at a fixed step. Four independent versions coexist — Original 1.7.3, Math 3.1.0, Math 2.0.4 and the fourth implementation 4.0.0.',
      'detail.dual-track': 'Dual-Track Card Space',
      'detail.dual-track.description': 'Two continuous tracks connect an upper and a lower card window. Switch between three spatial states and watch the cards travel and settle along the rails.',
      'tag.daynight': 'Day & night',
      'tag.minimal': 'Minimal',
      'tag.black': 'Pure black',
      'tag.physics': 'Physics',
      'tag.metal': 'Metal',
      'tag.reflection': 'Reflection',
      'tag.cards': 'Cards',
      'tag.space': 'Space',
      'tag.sound': 'Sound',
      'tag.glass': 'Liquid glass',
      'tag.botany': 'Botany',
      'tag.decay': 'Decay',
      'site.version': 'Site version'
    };

    const japanese = {
      'nav.contributors':'クリエイター・貢献者',
      'nav.settings':'設定','layout.toggle.two':'列を1つ増やす','layout.toggle.auto':'既定の列数に戻す',
      'nav.language':'言語を切り替え','account.entry':'ログイン / 新規登録','account.signout':'ログアウト',
      'settings.title':'設定','mario.home':'ホーム','mario.compass':'コンパス','mario.bookmarks':'ブックマーク',
      'search.placeholder':'作品を検索…','search.label':'作品を検索','empty.title':'該当する作品はありません',
      'search.found':'{n}件の作品が見つかりました','search.none':'一致する作品が見つかりません',
      'empty.noWorks':'まだ作品がありません','empty.noMatch':'一致する作品が見つかりません',
      'empty.bookmarkEmpty':'まだブックマークした作品はありません','empty.bookmarkNoMatch':'このフォルダーに一致する作品はありません',
      'empty.folderEmpty':'フォルダーは空です。作品をブックマークして追加してください。','empty.folderNoMatch':'一致するフォルダーはありません',
      'bookmarks.title':'ブックマーク','folders.new':'新しいフォルダー','folders.back':'フォルダー一覧に戻る',
      'folders.rename':'フォルダー名を変更','folders.delete':'フォルダーを削除','folders.count':'{n}件の作品',
      'folders.empty':'フォルダーはまだありません。「新しいフォルダー」から整理を始めましょう。',
      'folders.picker.title':'フォルダーに保存','folders.picker.new':'新しいフォルダー名','folders.picker.add':'追加',
      'folders.picker.close':'閉じる','folders.remove':'フォルダーから削除','bookmark.remove':'削除',
      'card.daylight':'Pixel Daylight Switch','card.orbit':'Pixel Orbit','card.marimba':'Marimba','card.marimba.aria':'Marimba の詳細を開く','detail.marimba':'Marimba','detail.marimba.description':'触れて演奏できる音と映像の実験。鍵盤をなぞると、音符が光の帯となって流れます。','card.thorn-switch':'Thorn Rose','card.thorn-switch.aria':'荊棘のバラの詳細を開く','detail.thorn-switch':'Thorn Rose','detail.thorn-switch.description':'バラと棘の蔓で編まれた植物のスイッチ。操作するたびに花は枯れへと進み、花びらが落ち、棘が土に刺さり、地面に痕跡を残します。','card.pixel-music-box':'ピクセル・オルゴール','card.pixel-music-box.aria':'ピクセル・オルゴールの詳細を開く','card.pixel-water-tracker':'ピクセル・ウォータートラッカー','card.pixel-water-tracker.aria':'ピクセル・ウォータートラッカーの詳細を開く','detail.pixel-music-box':'ピクセル・オルゴール','detail.pixel-music-box.description':'紙テープに穴を開けると、一コマずつコームの下を進み、8本の歯が穴に落ちて音が出ます。1周は16ステップ、Cメジャー・ペンタトニックなのでどんな配置でも濁りません。音はブラウザ内で合成し、音声ファイルは読み込みません。','detail.pixel-water-tracker':'ピクセル・ウォータートラッカー','detail.pixel-water-tracker.description':'黄色いカードに、水が1ピクセルずつ満ちていく。水面線が数字を切断し、水面上は濃紺、水中側はカード自身の黄色に変わる。水は120×120の論理ピクセル格子に描き、整数倍で拡大されるため、水面もディザも飛び散る飛沫も格子上に収まる。1杯250ml、目標は2L、記録はローカルに保存され、翌日にはリセットされる。','tag.music':'音楽','tag.hydration':'水分補給','chrome.v4':'V4 · 現行版','chrome.v3':'V3 · 旧版',
      'card.flower-numbers':'花の数字','card.flower-numbers.aria':'花の数字の詳細を開く','detail.flower-numbers':'花の数字','detail.flower-numbers.description':'芝生に花を並べて数字を描く作品。数字の字形をサンプルして点にし、花が1点ずつを担当します。花弁は実行時に描かれ、2.0版では種類ごとに4つのグラデーション版があります。数字が変わっても花は瞬間移動せず、下から順に飛び出して弧を描いて新しい位置に着地します。花時計にも切り替えられます。','flower.version.v1':'1.0 原版','flower.version.v2':'2.0 グラデーションの花弁',
      'card.roman-columns':'ローマの柱','card.roman-columns.aria':'ローマの柱の詳細を開く','detail.roman-columns':'ローマの柱','detail.roman-columns.description':'コードだけでモデリングしたローマの柱。モデルファイルはひとつもありません。柱身には24本の丸溝とエントーシス、柱础は回転成型、柱頭のアカンツスとヴォリュートはパラメトリック曲面、大理石の脈はシェーダーに注入した値ノイズで描いています。4つの版は一本のコーリント式柱から三柱の庭へと成長します。コーリント式柱、ギルトのソロモニック柱、そして人物の浮彫が巻き上がる柱。','columns.version.v1':'1.0 コーリント式柱','columns.version.v2':'2.0 コーリント式とソロモニック','columns.version.v3':'3.0 三柱の庭・天穹の柱','columns.version.v4':'4.0 三柱の庭・人物の柱',
      'card.jungle-rally':'ジャングラリー・車内視点','card.jungle-rally.aria':'ジャングラリーの詳細を開く','detail.jungle-rally':'ジャングラリー・車内視点','detail.jungle-rally.description':'雨天の森林ラリーの車内視点。フロントガラスの雨粒はレンダーターゲットに全画面シェーダーを重ねて描き、ワイパーが払う水の膜も同じ層に含まれます。ステアリング、スイッチパネル、手袋の手、ヘルメットのドライバーがすべて画面内に。2.0版では実際に走れます。カウントダウンでスタートし、6速シフト、エンジン音は4気筒の点火パルスと排気共鳴でリアルタイム合成し、コ・ドライバーが進入を告げます。','rally.version.v1':'1.0 車内の視点','rally.version.v2':'2.0 走れるレース',
      'card.pixel-radio':'ピクセル・ラジオ','card.pixel-radio.aria':'ピクセル・ラジオの詳細を開く','detail.pixel-radio':'ピクセル・ラジオ','detail.pixel-radio.description':'コードで描かれたピクセルラジオ。86MHzから110MHzの間で튜ーニングダイヤルを回すと、5つの放送局が入れ替わります。ステージは海に沈む太陽、灯りの点いた街並みが揺れるオシロスコープ、レーダーのスイープ、天から垂れるオーロラ。局が合いませんとピクセルノイズだけ。音はすべてその場で合成し、音声ファイルは一つもありません。','card.valley-year':'谷の一年','card.valley-year.aria':'谷の一年の詳細を開く','detail.valley-year':'谷の一年','detail.valley-year.description':'一年を駆け抜けるピクセルの谷。昼と夜は連続して流れ、季節ごとに地形と配色が変わります。天気は晴れ・雨・雪・霧・雷雨。夜は窓の灯り、天灯、蛍が実際に谷を照らします。空をクリックで天灯、岸をクリックで木を植える、水面をクリックで波紋。すべてコードで生成し、画像・フォント・音声ファイルは読み込みません。','section.controls':'操作',
      'card.magnetic-switch':'磁石スイッチ','card.magnetic-switch.aria':'磁石スイッチの詳細を開く','detail.magnetic-switch':'磁石スイッチ','detail.magnetic-switch.description':'磁力で引き寄せられる6つの金属ブロック。2.0は冷たい金属版で、18個の磁荷が3×3×2の格子に並び、库仑型の磁力で互いに引き合います。磁力は5〜8N、重力は25Nなので、磁石同士をくっつけるには手でドラッグしてやる必要があります。3.0のジェリー版は磁荷モデルをそのまま残し、描画と変形だけを差し替えました。ブロックは半透明の軟体になり、接する面にへこみが食い込み、離すとゆっくり元に戻ります。','magnet.version.v1':'2.0 メタル版','magnet.version.v2':'3.0 ジェリー版',
      'card.whale-tail':'クジラの尾','card.whale-tail.aria':'クジラの尾の詳細を開く','detail.whale-tail':'クジラの尾','detail.whale-tail.description':'大鮪は尾だけを残しました。DeepSeek公式マークの青いクジラをそのまま切り出して、2048×2048のオフスクリーンに描いて尾軸の座標系へ回転し、クリッピング多角形で尾びれを取り出します。切り口は起動時に1200点をサンプリングして求めた実際の交点で、推測ではありません。尾びれは深海中を漂い、縁にフレネルの明かり、全体の色はブランドブルー#4D6BFEです。',
      'card.water-drop':'一滴の水','card.water-drop.aria':'一滴の水の詳細を開く','detail.water-drop':'一滴の水','detail.water-drop.description':'黒い背景に白いワイヤーフレームのグリッド。その前に立つ最後の一滴です。屈折は本物で、光が滴を通る場所のグリッドは実際に曲がり、縁には色散の縁取りが走り、床のコースティクスは滴と一緒に動きます。滴はSDFで、球と円錐を滑らかに混ぜて上は尖り下は丸い形を作り、光線マーチングで法線を出してスネルの法則で視線を背後のグリッドへ折ります。RGBの三チャンネルで屈折率を少しずつ変えているので、縁の色の帯はそこから生まれます。すべてコードで生成し、画像・フォント・音声ファイルは読み込みません。',
      'card.stone-steps':'石段と白い花','card.stone-steps.aria':'石段と白い花の詳細を開く','detail.stone-steps':'石段と白い花','detail.stone-steps.description':'石段、苔、そして石割れの隙間に咲く白い花のかたまり。石は角を丸めた直方体にノイズで削り出したもので、一つひとつ違います。花、葉、草、苔、花粉、破片はすべてコードで生成し、画像・フォント・外部リソースは読み込みません。2.0のリアル版は環境光、露、六種類のランダムな花びら形状、バンプマップ、高周波テクスチャ、そしてわずかな色散を加えました。画面を押したままなぞると花がわずかに押し開かれ、放すとゆっくり元に戻ります。',
      'steps.version.v1':'1.0 ベース版','steps.version.v2':'2.0 リアル版',
      'flower.version.v3':'3.0 原版','flower.version.v4':'4.0 生長版',
      'card.flower-bottle':'瓶の中の花','card.flower-bottle.aria':'瓶の中の花の詳細を開く','detail.flower-bottle':'瓶の中の花','detail.flower-bottle.description':'木のテーブルの上のガラス瓶、その中の水、そして一輪の白いアネモネ。画面全体がひとつのフラグメントシェーダーで、カメラから画素ごとに光線を飛ばして進め、ガラスと水は屈折率で二度曲げ、Halton 列でサンプルを揺らしてフレームごとに積算します。画像・モデル・フォント・外部スクリプトは一切読み込みません。4.0 は 9 秒かけて空気の泡から瓶の中の花へ育つ成長タイムラインを追加した版、3.0 は開いた瞬間から収束を始める原版です。',
      'card.dream-crossroad':'ホワイトチャペル地区の酒場','card.dream-crossroad.aria':'ホワイトチャペル地区の酒場の詳細を開く','detail.dream-crossroad':'ホワイトチャペル地区の酒場','detail.dream-crossroad.description':'1888 年ホワイトチャペル地区の労働者階級の酒場、パブリックバー内景。Godot 4.8 で製作し WebGL2（Compatibility）へ書き出しました。一人称で歩けます。入ると自由に歩けます。右上のボタンで、ドア・カウンター・暖炉・窓をゆっくり一周するツアーを 시작でき、いつでもサムスティックや WASD で自分で歩き、頭を向け、最初からやり直せます。',
      'card.blade-flash':'刃光','card.blade-flash.aria':'刃光の詳細を開く','detail.blade-flash':'刃光',
      'detail.blade-flash.description':'画面を指でなぞると、暗い中に青白い三日月形の刃が走ります。飛沫が散り、床が照らされ、指を離せば同じ軌道をもう一度強く斬ります。2.0 には隠し要素があります。素早く G の字を書くと、画面が静止し、ひび割れ、空間が深い宇宙に裂けて、ふたたび閉じじます。3.0 は刃光を作り直し、刃先・芯・刃身の三層に分け、速度で色味を変えます。命中すると星形の光芒と衝撃の輪が広がります。',
      'blade.version.v1':'1.0 シンプル版','blade.version.v2':'2.0 隠し要素版','blade.version.v3':'3.0 フルレンダー版',
      'card.chernobyl-corridor':'チェルノブイリの放射線回廊','card.chernobyl-corridor.aria':'チェルノブイリの放射線回廊の詳細を開く','detail.chernobyl-corridor':'チェルノブイリの放射線回廊',
      'detail.chernobyl-corridor.description':'放棄されたコンクリート回廊を、一人称で歩きます。破れた窓から差し込む陽光が、空気中に浮く塵を照らします。画面をドラッグして周囲を見回し、下のボタンやダイヤルで歩けます。回廊も壁も窓からの光も床も、すべてシェーダーがその場で計算していて、モデルファイルは読み込みません。3.0 は昼夜の切り替えを加えました。夜は懐中電灯を持ち、光の円錐は視線とともに動き、距離とともに弱まり、壁に鋭い境界を落とします。',
      'corridor.version.v1':'1.0 ベース版','corridor.version.v2':'2.0 写真レベル版','corridor.version.v3':'3.0 写真レベル 2',
      'card.coldfire':'冷焔','card.coldfire.aria':'冷焔の詳細を開く','detail.coldfire':'冷焔',
      'detail.coldfire.description':'暗がりに浮かぶ、コードで生成された白い花。4 輪 18 枚の花びら、88 本の雄しべ、花心と花托はすべて実行時に計算されるメッシュで、テクスチャもモデルファイルもありません。約 23 秒で一巡：花びらが一枚ずつ花から剥がれ、遠くへ飛ぶものもあればその場で燃えるものもあり、一枚はこちらへ向かって飛んできて中央から焼け抜け、穴から下の花が見えます。燃焼の前線が先端と片側の縁から内側へ進み、まず炭化して黒くなり、次に穴が開いて焼け抜け、冷たい青の余燼・冷たい炎・煙になって崩れます。焼け落ちたあとは再び咲きます。ポインタでなぞると余燼を払い、タップすると近くの花びらに火がつきます。ボタンも文字もありません。',
      'card.cloud-ridge-descent':'クラウド・リッジ降下','card.cloud-ridge-descent.aria':'クラウド・リッジ降下の詳細を開く','detail.cloud-ridge-descent':'クラウド・リッジ降下','detail.cloud-ridge-descent.description':'黄金时刻の無限 downhill スキー。稜線、雪原、雲海、空、光はすべてコードで生成しています。大気散射の空、GGX の雪面ハイライト、プレイヤーについて動くシャドウマップ、HDR のブルームと光芒。稜線は数百メートルごとに崖になり、50-70メートル・約3秒的空中で飛べます。空中の姿勢で着地が決まり、平らに着地すればコンボは伸び、傾きすぎれば転落します。ボタンはありません。画面を上下にスワイプして姿勢を操作し、横にスワイプしてカーヴし、指を離せば中立に戻ります。デスクトップでは矢印キーと同じです。高さ場は JavaScript と GLSL に二重に置き、GPU の読み戻しで点ごとに突き合わせて，所以你乗り的土地と見える土地がずれることはありません。','tag.snow':'雪原',
      'detail.siri-glass.description':'上部のカプセルを軽くタップすると、Apple のダイナミックアイランドが実際に伸びるのと同じように育ちます。純黒のカプセルがカードへ広がり、幅・高さ・角丸がそれぞれ独自の減衰不足のバネで動き、わずかに行き過ぎてから落ち着きます。左に Siri の光球が燈り、タイトルと五本の波形バーが時間差で入り、下半分をタップすると思考状態に入ります。2.5.0 は DOM と四本のバネによる書き直し版で、2.2.0 の液態ガラス泡、2.3.0 光学実験、2.4.0 パラメータ実験はバージョンから切り替えられます。',
      'tag.still-life':'静物','tag.first-person':'一人称',
      'tag.sculpture':'彫刻','tag.procedural':'プロシージャル','tag.rain':'雨','tag.driving':'走行',

      'card.globe':'Contributors Globe','card.corridor':'The Bookmark Hall','card.navigation':'Navigation Interaction System','card.pressure':'FOLD Origami Switch',
      'card.globe.aria':'Contributors Globe の詳細を開く','card.corridor.aria':'Bookmark Hall の詳細を開く','card.navigation.aria':'Navigation Interaction System の詳細を開く','card.pressure.aria':'FOLD 折り紙スイッチの詳細を開く',
      'detail.globe':'Contributors Globe','detail.corridor':'The Bookmark Hall','detail.navigation':'Navigation Interaction System','detail.pressure':'FOLD',
      'detail.globe.description':'オープンソースの貢献者を、探索できる地球上に表示します。地球を回転し、旗やアバターを確認し、作者を検索して、その人の作品へ直接移動できます。',
      'detail.corridor.description':'ブックマークの一覧を、歩いて進める空間へ。Canvas 2D のレイキャスティングで回廊をリアルタイムに描き、保存した作品を壁の額縁として展示します。',
      'detail.navigation.description':'ホーム、コンパス、ブックマーク。3つのピクセル風ブロックで構成されたナビゲーションです。状態、押下フィードバック、画面切り替え、履歴を備えています。',
      'feature.globe.title':'地球を探索',
      'feature.globe.description':'地球を回転させ、投稿者のマーカーやプロフィールを確認できます。作者の検索や昼夜の切り替えにも対応。埋め込み時はデータが空で、投稿入口は初期状態で非表示です。',
      'feature.corridor.title':'空間体験',
      'feature.corridor.description':'回廊を進み、壁に並ぶ額縁の作品を閲覧できます。ブックマーク情報はホストページから渡され、訪問者のアカウントやローカルストレージは読み取りません。',
      'feature.navigation.title':'インタラクションサンプル','feature.pressure.title':'折りたたみ、そして展開','feature.pressure.description':'カプセルは動かず、内部の紙だけが形を変えます。スライダーの移動に合わせて四つの面が開き、折り目を残したまま静かに収まります。',
      'feature.navigation.description':'ピクセル風ボタンのサンプルを24種類収録。マウスとキーボードで操作でき、クリック時は選択イベントを通知するだけで、サイトのルーティングを乗っ取りません。',
      'tag.interaction':'インタラクション','tag.visualization':'データビジュアライゼーション','tag.spatial':'空間インタラクション','tag.pixelart':'プロシージャル・ピクセルアート','tag.interface':'インターフェースデザイン','tag.micro':'マイクロインタラクション',
      'action.open.globe':'コンパスで地球を探索','action.open.corridor':'ブックマーク回廊へ','action.open.home':'ホームに戻ってナビゲーションを見る',

      'card.daylight.aria':'Pixel Daylight Switch の詳細を開く','card.orbit.aria':'Pixel Orbit の詳細を開く',
      'tag.pixel':'ピクセルアート','detail.daylight':'Pixel Daylight Switch','detail.orbit':'Pixel Orbit',
      'detail.daylight.description':'屈折するガラススイッチの中に広がる小さなピクセルの世界。スイッチを動かすと、昼から夕暮れ、夜へと自然に移り変わります。海辺の灯台は操作できるシーンのひとつです。',
      'detail.orbit.description':'時間とともに変化する小さなピクセル世界。リングをドラッグしたり時刻を調整したりして、朝から真夜中まで空や太陽、月、雲、家の明かりの変化を楽しめます。',
      'feature.daylight.scale.title': 'スイッチの尺度',
      'feature.daylight.scale.p1': '実物のスイッチが持つ明確な手触りを残しつつ、もっと柔らかな変化を乗せたいと思いました。角形の境界が秩序を担い、流れる光が感情を担います。その二つが出会って、この作品の性格になります。',
      'feature.daylight.scale.p2': '短暂く留まるにも、繰り返し触るにも向いています。ひねるたびに、小さな一日中の旅が始まります。',
      'feature.daylight.time.title': '時をひねる',
      'feature.daylight.time.p1': 'オンとオフを切り替えるだけのボタンではありません。時間を、触れて確かめられる連続の過程に変えます。白昼、黄昏、夜は孤立した三つの状態ではなく、遷移と感情を持った一つの光の変化になります。',
      'feature.daylight.time.p2': 'シーンは背景ではなく、変化を運ぶ器です。同じ時間でも、空間が違えば受け取り方が変わります。',
      'feature.orbit.composition.title': '构图は一つではない',
      'feature.orbit.composition.p1': '惑星版は世界の球面感を強調し、田舎版は視線を日常生活の縮尺へ戻し、環世界版は軌道そのものを主役にします。',
      'feature.orbit.composition.p2': '各版は単なる着せ替えではありません。異なる構図で同じ問いに答えます。時間の変化をどう見せるか。',
      'feature.orbit.motion.title': '世界を回す',
      'feature.orbit.motion.p1': 'ピクセルリングは、操作できる軌道として時間を具体化します。単純な昼夜切り替えではなく、世界が時間とともにどう変わり続けるかを見つめます。空の色、太陽と月の位置、家の灯りの明暗。',
      'feature.orbit.motion.p2': 'リングは時間の目盛りであり、シーンを組み立てる原理でもあります。抽象的な時間に、位置と方向と距離を与えます。',
      'feature.globe.place.title': 'データに場所を',
      'feature.globe.place.p1': '地理位置があれば、データは表の列の一つではなくなります。球体が全体の関係を示し、マーカーが入口になり、プロフィールが具体的な情報を補います。遠い場所から分布を読み取り、近づいて一人ずつ確かめていく姿です。',
      'feature.globe.place.p2': 'この作品は、一度に読み切るのではなく、ゆっくり探しながら楽しむことを想定しています。',
      'feature.globe.names.title': '名前から世界へ',
      'feature.globe.names.p1': 'リポジトリは協業を記録しますが、協力者同士の空間的な関係を目で捉えることはほとんどありません。投稿者地球は、その情報を地球上のマーカーへ変え、探索のたびに発見が生まれます。',
      'feature.globe.names.p2': '回転できる地理のキャンバスであり、オープンソースコミュニティの見る一つの方法です。地球をドラッグして視点を動かし、マーカーを探し、選んで投稿者のプロフィールを読み、そこから関連作品へ進みます。',
      'feature.corridor.roam.title': 'コレクションも歩ける',
      'feature.corridor.roam.p1': '回廊は二次元のリストを、方向と距離のある空間へ変えます。遠くの額縁が視線を引き、近づくと内容が次の入口になり、閲覧にリズムが生まれます。',
      'feature.corridor.roam.p2': 'すべてのリストを置き換えるものではなく、コレクションにもう一つの、空間感のある開き方を提供します。',
      'feature.corridor.archive.title': 'コレクションへ入る',
      'feature.corridor.archive.p1': 'コレクション回廊は、従来のブックマーク一覧の読み方を変えようとします。項目を探索できる空間に入れ、スクロールし続けるのではなく、動きと観察で中身を見つけていきます。',
      'feature.corridor.archive.p2': '空間そのものが索引になり、額縁が作品への入口になります。回廊はホストページが渡したデータだけを表示し、閲覧者のアカウントやローカル保存は読みません。',
      'feature.navigation.character.title': 'ボタンに性格を与える',
      'feature.navigation.character.p1': 'ボタンはアイコンを入れる器ではありません。押したときの位移、戻るときのリズム、反応が返ったときのフィードバックが、界面の感じ方を左右します。',
      'feature.navigation.character.p2': 'このシステムでは 24 個のピクセルボタンをサンプルとして、それぞれの押下アニメーションと状態変化を単体で探ります。ボタンごとに固有のタイミングを持たせることも、組み合わせたり連動させることもできます。',
      'project.link':'プロジェクトを見る','gallery.scenes':'シーン','gallery.versions':'ビジュアルバージョン',
      'compare.title':'シーン比較','compare.hint':'フレームをタップして、シーン選択を適用する表示を選びます。作品自体はそのまま操作できます。',
      'compare.selected':'選択中','compare.selectMain':'メイン表示を選択','compare.selectSub':'比較表示を選択','compare.toggle':'バージョン比較',
      'contributors.title':'開発者を見る','compass.view.title':'コンパス','compass.view.note':'地球を展開しています…',
      'globe.view.title':'貢献者の地球','globe.loading':'地球を展開しています…','globe.night':'夜景','globe.day':'昼景',
      'globe.cta':'＋ 自分の旗を追加','globe.cta.title':'GitHub から投稿すると、あなたの旗を立てます',
      'globe.search.placeholder':'作者を検索…','globe.stats':'{countries}か国の{count}人の作者',
      'globe.empty':'まだ貢献者はいません。最初の旗を立てましょう','globe.nowebgl':'この端末は WebGL に対応していません。リストを表示します。',
      'globe.error':'地球を読み込めませんでした：{msg}','globe.network':'ネットワークエラー','globe.retry':'再試行','globe.close':'閉じる',
      'globe.work':'作品を見る · {title}','embed.title':'ページに埋め込む',
      'embed.note':'下のコードをコピーすると、作品をページに表示できます。スタイルは専用コンテナ内に収まり、ページのレイアウトには影響しません。',
      'embed.note.daylight':'作品はこのスクリプトの上に表示されます。data-scene を countryside / japanese-street / apartment / seaside / mountain-cabin に変更すると別のシーンを表示できます。',
      'embed.note.orbit':'data-scene で countryside、planet、world を選択し、data-composition で art（ホーム表示用の切り抜き）または full（リング全体）を選択します。',
      'embed.note.globe':'このコードでは投稿入口を無効にしています。自分の投稿者を表示するには、data-contributors-src に自分でホストした HTTPS の JSON ファイルを指定してください。',
      'embed.note.corridor':'setItems() に自分のブックマーク配列を渡してください。サンプルのタイトルと URL は置き換えてください。訪問者のブックマークは読み取りません。',
      'embed.note.navigation':'24種類すべてを表示します。data-sample="7" で1つだけ、data-samples="0,2,7,14" で複数を選択できます。',
      'embed.copy':'コピー','embed.copied':'コピーしました','explore.title':'もっと見る',
      'orbit.version.planet':'惑星','orbit.version.countryside':'田園','orbit.version.world':'リングワールド',
      'orbit.note.planet':'球体地形 · 昼夜の軌道','orbit.note.countryside':'田舎の家 · 昼夜の移り変わり','orbit.note.world':'168 px · 昼夜ダイヤル',
      'scene.countryside':'田舎の家','scene.japanese-street':'日本の街並み','scene.apartment':'モダンなアパート',
      'scene.seaside':'海辺の灯台','scene.mountain-cabin':'山小屋',
      'action.bookmark':'作品をブックマーク','action.expand':'作品エリアを拡大','action.restore':'作品の詳細に戻る',
      'action.close':'作品の詳細を閉じる',
      'bookmarks.eyebrow':'YOUR PERSONAL COLLECTION',
      'bookmarks.title.main':'好きな作品を、',
      'bookmarks.title.accent':'ここに大切に。',
      'bookmarks.note':'また見たい作品をここに残しましょう。フォルダーを作って、自分らしく整理できます。',
      'action.open':'作品を開く','action.source':'ソースを見る','action.prompt':'プロンプトをコピー','section.versions':'バージョン',
      'action.submit':'作品を投稿','detail.updated':'最新版の更新日','nav.prev':'前へ','nav.next':'次へ',
      'sort.label':'並び替え','sort.updated.desc':'新しい順','sort.updated.asc':'古い順','sort.size.desc':'コードが多い順','sort.size.asc':'コードが少ない順',
      'card.red':'紅','card.red.aria':'紅の詳細を開く','detail.red':'紅',
      'detail.red.description':'純黒そのものを作品としたミニマルな視覚実験。テクスチャもグラデーションもアニメーションも操作要素もなく、画面は作品自身が純黒に描きます。「変化がないこと」が表現です。',
      'detail.liquid':'水銀リキッドスイッチ',
      'detail.liquid.description':'動かせる水銀スイッチ。バネで動く本体、メタボール表面、飛沫と回流はすべて固定ステップでリアルタイムに計算されます。4つの独立したバージョンが并存：オリジナル 1.7.3、数学版 3.1.0、数学版 2.0.4、第4版 4.0.0。',
      'detail.dual-track':'デュアルトラック・カードスペース',
      'detail.dual-track.description':'2本の連続した軌道が上下のカードウィンドウをつなぎます。3つの空間状態を切り替えて、カードが軌道に沿って動き、収まる様子を確認できます。',
      'tag.daynight':'昼夜','tag.minimal':'ミニマル','tag.black':'純黒','tag.physics':'物理','tag.metal':'メタル','tag.reflection':'反射','tag.cards':'カード','tag.space':'空間','tag.sound':'音','tag.glass':'液体ガラス','tag.botany':'植物','tag.decay':'枯れ',
      'site.version':'サイトバージョン'
    };

    // [字符串 key, 目标选择器, 属性名(留空表示改文本)]
    const targets = [
      ['nav.settings', '#settings-toggle', 'aria-label'],
      ['layout.toggle.two', '#layout-toggle', 'aria-label'],
      ['layout.toggle.two', '#layout-toggle', 'title'],
      ['nav.language', '#language-toggle', 'aria-label'],
      ['account.entry', '#account-entry'],
      ['search.placeholder', '#search-input', 'placeholder'],
      ['search.label', '#search-input', 'aria-label'],
      ['empty.title', '#empty-state .empty-title'],
      ['card.daylight', '#lighthouse-card .card-title'],
      ['card.orbit', '#pixel-orbit-card .card-title'],
      ['card.chrome-cube', '#chrome-cube-card .card-title'],
      ['card.marimba', '#marimba-card .card-title'],
      ['card.marimba.aria', '#marimba-card', 'aria-label'],
      ['card.siri-glass', '#siri-glass-card .card-title'],
      ['card.siri-glass.aria', '#siri-glass-card', 'aria-label'],
      ['card.thorn-switch', '#thorn-switch-card .card-title'],
      ['card.pixel-music-box', '#pixel-music-box-card .card-title'],
      ['card.pixel-music-box.aria', '#pixel-music-box-card', 'aria-label'],
      ['card.pixel-water-tracker', '#pixel-water-tracker-card .card-title'],
      ['card.pixel-water-tracker.aria', '#pixel-water-tracker-card', 'aria-label'],
      ['card.flower-numbers.aria', '#flower-numbers-card', 'aria-label'],
      ['card.roman-columns.aria', '#roman-columns-card', 'aria-label'],
      ['card.jungle-rally.aria', '#jungle-rally-card', 'aria-label'],
      ['card.pixel-radio.aria', '#pixel-radio-card', 'aria-label'],
      ['card.valley-year.aria', '#valley-year-card', 'aria-label'],
      ['card.magnetic-switch.aria', '#magnetic-switch-card', 'aria-label'],
      ['card.whale-tail.aria', '#whale-tail-card', 'aria-label'],
      ['card.water-drop.aria', '#water-drop-card', 'aria-label'],
      ['card.stone-steps.aria', '#stone-steps-card', 'aria-label'],
      ['card.flower-bottle.aria', '#flower-bottle-card', 'aria-label'],
      ['card.dream-crossroad.aria', '#dream-crossroad-card', 'aria-label'],
      ['card.cloud-ridge-descent.aria', '#cloud-ridge-descent-card', 'aria-label'],
      ['card.blade-flash.aria', '#blade-flash-card', 'aria-label'],
      ['card.chernobyl-corridor.aria', '#chernobyl-corridor-card', 'aria-label'],
      ['card.coldfire.aria', '#coldfire-card', 'aria-label'],
      ['card.red', '#red-card .card-title'],
      ['card.red.aria', '#red-card', 'aria-label'],
      ['card.thorn-switch.aria', '#thorn-switch-card', 'aria-label'],
      ['card.chrome-cube.aria', '#chrome-cube-card', 'aria-label'],
      ['card.daylight.aria', '#lighthouse-card', 'aria-label'],
      ['card.orbit.aria', '#pixel-orbit-card', 'aria-label'],

      ['card.globe', '#contributors-globe-card .card-title'],['card.corridor', '#bookmarks-corridor-card .card-title'],
      ['card.globe.aria', '#contributors-globe-card', 'aria-label'],['card.corridor.aria', '#bookmarks-corridor-card', 'aria-label'],
      ['detail.marimba', '#marimba-work-panel h1'],
      ['detail.marimba.description', '#marimba-work-panel .detail-description'],

      ['detail.daylight', '#detail-title'],
      ['detail.orbit', '#orbit-detail-title'],
      ['compare.toggle', '#compare-toggle'],
      ['compare.hint', '.compare-hint'],
      ['compare.selected', '.cmp-ring-badge'],
      ['action.bookmark', '#bookmark-card', 'aria-label'],
      ['action.expand', '#expand-artwork', 'aria-label'],
      ['action.close', '#close-card', 'aria-label'],
    ];

    // 视觉版本：英文按 data 属性取值，中文从 DOM 读
    const orbitVersions = {
      planet: ['orbit.version.planet', 'orbit.note.planet'],
      countryside: ['orbit.version.countryside', 'orbit.note.countryside'],
      world: ['orbit.version.world', 'orbit.note.world']
    };
    // 场景选择：英文按 data 属性取值，中文从 DOM 读
    const scenes = {
      countryside: 'scene.countryside',
      'japanese-street': 'scene.japanese-street',
      apartment: 'scene.apartment',
      seaside: 'scene.seaside',
      'mountain-cabin': 'scene.mountain-cabin'
    };

    let language = (() => { try { const saved = localStorage.getItem('site-language'); return ['zh','en','ja'].includes(saved) ? saved : 'zh'; } catch (_) { return 'zh'; } })();
    // 中文原文按「元素」缓存，不按 key 缓存。
    // 同一个 key 可能命中多个元素（例如选择器写宽了，命中了面板里的全部段落）。
    // 若按 key 缓存，缓存里只会留下第一个元素的中文，
    // 切回中文时其余元素会被写成同一句话——段落就重复了。
    const original = new WeakMap();

    const remember = (el, attr) => {
      if (!original.has(el)) original.set(el, attr ? el.getAttribute(attr) : el.textContent);
      return original.get(el);
    };
    const put = (key, el, attr, lang) => {
      if (!el || !strings[key]) return;
      const zh = remember(el, attr);
      const translated = lang === 'en' ? strings[key] : lang === 'ja' ? (japanese[key] || strings[key]) : zh;
      if (attr) el.setAttribute(attr, translated);
      else el.textContent = translated;
    };

    const apply = lang => {
      targets.forEach(([key, selector, attr]) => {
        // 一个选择器可能命中多个元素（比如两个详情面板各有一个贡献者按钮），
        // 以前只用 querySelector 取第一个，第二个面板在英文态就留了中文。
        document.querySelectorAll(selector).forEach(el => put(key, el, attr, lang));
      });
      // 通用翻译入口：HTML 里标了 data-i18n 的元素按 key 查表。
      document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (key) put(key, el, null, lang);
      });
      document.querySelectorAll('[data-orbit-version]').forEach(el => {
        const pair = orbitVersions[el.dataset.orbitVersion];
        if (!pair) return;
        put(pair[0], el.querySelector('strong'), null, lang);
        put(pair[1], el.querySelector('.orbit-scene-note'), null, lang);
      });
      document.querySelectorAll('[data-scene-choice]').forEach(el => {
        put(scenes[el.dataset.sceneChoice], el.querySelector('strong'), null, lang);
      });
    };

    // 给 main.js 用的取词接口（动态文案：搜索状态、空状态、放大按钮）
    window.siteI18n = {
      get lang() { return language; },
      t(key, vars) {
        let value = language === 'ja' ? (japanese[key] || strings[key]) : strings[key];
        if (value == null) return null;
        if (vars) {
          Object.keys(vars).forEach(name => {
            value = value.split('{' + name + '}').join(vars[name]);
          });
        }
        return value;
      }
    };

    button.addEventListener('click', () => {
      language = language === 'zh' ? 'en' : language === 'en' ? 'ja' : 'zh';
      try { localStorage.setItem('site-language', language); } catch (_) {}
      apply(language);
      document.documentElement.lang = language === 'en' ? 'en' : language === 'ja' ? 'ja' : 'zh-CN';
      button.textContent = language === 'zh' ? 'EN' : language === 'en' ? '日本語' : '中文';
      button.setAttribute('aria-label', language === 'ja' ? '言語を切り替え' : language === 'en' ? 'Switch language' : '切换语言');
      // 动态文案（搜索状态 / 空状态 / 放大按钮）由 main.js 重新渲染
      document.dispatchEvent(new CustomEvent('site:languagechange', { detail: { language } }));
    });
    document.documentElement.lang = language === 'en' ? 'en' : language === 'ja' ? 'ja' : 'zh-CN';
    button.textContent = language === 'zh' ? 'EN' : language === 'en' ? '日本語' : '中文';
    apply(language);
    if (language !== 'zh') document.dispatchEvent(new CustomEvent('site:languagechange', { detail: { language } }));
  })();
