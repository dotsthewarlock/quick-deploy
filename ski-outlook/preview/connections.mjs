// Direct terminal connections only. Lift ID -> [incoming, outgoing].
// Trail entries use [provider ID, exact name]. ReportPal exposes names only.
export const connections = {
 // https://cdn.sanity.io/files/ud45da4u/the-highlands/2b808578555a4836d020ceb9c975fea82cfbef39.pdf
 highlands:{
  1:[[[null,"Amy's Run"]],[[null,"Amy's Run"],[null,"Amy's Escape"]]], // Amy's
  2:[[[null,"South Camelot"]],[[null,"Upper Camelot"],[null,"Leprechaun"]]], // Camelot 6
  3:[[[null,"North Challenger"]],[[null,"North Challenger"],[null,"South Challenger"],[null,"Couloir"]]], // Challenger
  4:[[[null,"K-2"]],[[null,"Heather"],[null,"Little John"]]], // Heather Express
  5:[[[null,"Stephen's Pass"]],[[null,"Lois Lane"],[null,"Ross Ravine"]]], // Interconnect
  7:[[[null,"Leslie's Quest"]],[[null,"Leslie's Quest"],[null,"Bucky's"],[null,"Floradora"]]], // North Face
 },
 // https://www.okemo.com/-/aemasset/sitecore/okemo/maps/winter-2025-2026/20251120_OK_winter-trail_map_001.pdf
 okemo:{
  3618:[[[3649,"Sachem"]],[[3644,"Easy Street"],[3649,"Sachem"],[3662,"Link"]]], // Sachem Quad
  3718:[[[3741,"Fairway"]],[[3741,"Fairway"]]], // F-10 Carpet
  5844:[[[3742,"Galaxy Bowl"]],[[3742,"Galaxy Bowl"]]], // Skywalker Carpet
  3640:[[[3624,"Inn Bound"]],[[3626,"Spur Line"],[3622,"Expresso"]]], // Coleman Brook Express Quad
  3641:[[[3632,"Quantum Leap"],[3629,"Lower Limelight"],[3622,"Expresso"]],[[3627,"Sunset Strip"],[3630,"Tuckered out"],[3632,"Quantum Leap"],[3634,"Vortex"]]], // Quantum Six
  5845:[[[3621,"Bright Star Basin"]],[[3621,"Bright Star Basin"]]], // Stargazer
  3617:[[[3674,"Upper Timberline"]],[[3674,"Upper Timberline"]]], // Evergreen Summit Express
  3614:[[[3666,"Lower World Cup"],[3652,"Zip"],[3660,"Willie's Way"],[3663,"Lower Chief"]],[[3682,"Fast Lane"],[3661,"Jolly Green Giant"],[3655,"Countdown"]]], // Sunburst Six
  3615:[[[11329,"Progression Park"]],[[3679,"Black Out"]]], // Black Ridge Triple
  3616:[[[3664,"Fall Line"],[3728,"Rimrock"]],[[3693,"Upper Fall Line"],[3642,"Buckhorn"],[3651,"Upper Mtn Road"],[3728,"Rimrock"]]], // Glades Peak Quad
  5671:[[[11328,"Halfpipe"]],[]], // The Pull
  3716:[[[3703,"Village Run"],[3709,"Screamin' Demon"],[3704,"Boomerang"],[3711,"Sidewinder"]],[[3701,"Roundhouse Run"],[3713,"Exhibition"],[3705,"Express Lane"],[3696,"Coleman Brook"],[3706,"Heavens Gate"]]], // Solitude Express Quad
  3717:[[[3707,"Line Drive"],[3697,"Day Break"],[7054,"Lower Moonshadow"]],[[3707,"Line Drive"]]], // Morning Star Triple
  3738:[[[3721,"Dream Weaver"],[6025,"Lower Wild Thing"],[3724,"Catnap"]],[[3721,"Dream Weaver"],[3722,"Sun Dog"],[3726,"Moon Dog"]]], // South Face Express Quad
  3739:[[[3723,"Suncatcher"]],[[3723,"Suncatcher"]]], // Sunshine Quad
  3619:[[[3740,"Homeward Bound"]],[[3740,"Homeward Bound"]]], // South Ridge Quad A
  3620:[[[3746,"Open Slope"]],[[3746,"Open Slope"]]], // South Ridge Quad B
  11792:[[[3748,"Ski School Slope"]],[[3748,"Ski School Slope"]]], // Ski and Ride School Carpet
 },
 // https://scene7.vailresorts.com/is/image/vailresorts/20261014_VL_front-side-winter-trail-partners_map_001 and Back Bowls + Blue Sky Basin maps
 vail:{
  4922:[[[4908,"In The Wuides"],[6961,"Champagne Glade"]],[[6961,"Champagne Glade"]]], // Earl's Express #38
  4923:[[[4903,"Cloud 9 - Lower"]],[[4906,"Grand Review"],[4914,"Hornsilver"],[4918,"Resolution"]]], // Pete's Express #39
  4924:[[],[[4905,"Cloud 9 - Upper"]]], // Skyline Express #37
  4936:[[],[[4926,"Gillett's Dream"],[4927,"Poppy Fields East"]]], // Orient Express #21
  4937:[[[11270,"Tea Cup Glades"],[5187,"Marmot Valley"]],[[4935,"Sweet N Sour"]]], // Tea Cup Express #36
  4938:[[],[[4928,"Poppy Fields West"]]], // Wapiti Platter #24
  4956:[[[4939,"Game Trail"],[4940,"Lost Boy"]],[[4947,"Showboat"],[4940,"Lost Boy"]]], // Game Creek Express #7
  4975:[[[5133,"Blue Ox"],[5138,"Highline"],[5139,"Log Chute"]],[[5138,"Highline"],[5133,"Blue Ox"],[5142,"Rogers Run"]]], // Highline Express #10
  4977:[[[4961,"Gopher Hill"]],[[4961,"Gopher Hill"]]], // Gopher Hill #12
  5042:[[[4982,"Born Free - Lower"]],[[5010,"Born Free - Upper"],[4939,"Game Trail"]]], // Eagle Bahn Gondola #19
  5190:[[],[[5068,"Avanti - Upper"]]], // Avanti Express #2
  5043:[[[4982,"Born Free - Lower"]],[]], // Born Free Express #8
  5044:[[],[[4989,"Cub's Way - Upper"]]], // Pride Express #26
  5045:[[[5014,"Cascade Way"]],[[4999,"Post Road"]]], // Cascade Village #20
  5113:[[[5077,"Christmas"]],[[5085,"Ramshorn - Upper"]]], // Mountaintop Express #4
  5114:[[[5080,"Hunky Dory"]],[[5080,"Hunky Dory"]]], // Wildwood Express #3
  5118:[[],[[5116,"Inner Mongolia"],[5117,"Outer Mongolia"]]], // Mongolia Platter #22
  5144:[[[5120,"Flap Jack - Lower"],[5141,"Pronto"]],[[5918,"North Rim"],[5143,"South Rim"],[5124,"Timberline Catwalk"]]], // Northwoods Express #11
  5145:[[[5132,"Whiskey Jack"]],[[5122,"Sourdough"]]], // Sourdough Express #14
  8023:[[[5160,"Sun Down Catwalk"]],[[5159,"Straight Shot"]]], // Sun Down Express #17
  5179:[[[5165,"Sun Up Catwalk"]],[[5166,"The Slot"]]], // High Noon Express #5
  5180:[[[5166,"The Slot"],[5172,"Headwall"],[5178,"Yonder Gully"]],[[5176,"Over Yonder"],[5132,"Whiskey Jack"]]], // Sun Up Express #9
  5189:[[[5093,"38"],[5104,"Pepi's Face"]],[[5057,"Lionsway - Upper"]]], // Gondola One
 },
 // https://www.breckenridge.com/-/aemasset/digital-experience-assets-library/destination-resorts/breckenridge/mountain-operations/winter-2026-2027/20261103_BR_winter-trail_map_001.pdf
 breckenridge:{
  2344:[[[5878,"Boneyard"]],[]], // 6-Chair
  2385:[[],[[2374,"Reverie"],[2365,"Bliss"],[2375,"Intuition"]]], // Kensho SuperChair
  2386:[[[2390,"Monte Cristo"],[2372,"Lost Horizon"]],[[2372,"Lost Horizon"]]], // Zendo Chair
  6911:[[[2387,"Angel's Rest"],[2389,"Lincoln Meadows"]],[[2387,"Angel's Rest"],[2390,"Monte Cristo"]]], // Freedom SuperChair
  2396:[[[2391,"Pioneer"],[2388,"Fort Mary B"],[2392,"Swan City"],[2390,"Monte Cristo"]],[[2391,"Pioneer"],[2393,"Wirepatch"]]], // Independence SuperChair
  2445:[[[6943,"Crescendo"],[2412,"Springmeier"]],[[2421,"4 O'Clock"],[5896,"Columbine"]]], // Colorado SuperChair
  2450:[[[11266,"Park Lane"]],[[11266,"Park Lane"],[2411,"Powerline"]]], // Five SuperChair
  2446:[[[5908,"Lower Sundown"]],[]], // Peak 8 SuperConnect
  2451:[[[2409,"Dyersville"]],[[2414,"Trygve's"]]], // Rip's Ride
  2448:[[],[[2431,"Little Johnny"]]], // Rocky Mountain SuperChair
  2452:[[[2478,"Snowflake"]],[[2415,"Twister"]]], // Snowflake
  2457:[[[5896,"Columbine"]],[[2517,"Pika"]]], // Horseshoe Bowl T-Bar
  2343:[[],[[2466,"Imperial Ridge"],[2465,"Imperial Bowl"]]], // Imperial SuperChair
  2505:[[[5908,"Lower Sundown"]],[[2487,"Sundown"],[2483,"Columbia"]]], // Beaver Run SuperChair
  2506:[[],[[2488,"Upper Lehman"],[2482,"Cashier"],[2494,"Sizzler"]]], // Mercury SuperChair
  2507:[[[2477,"Silverthorne"]],[[2477,"Silverthorne"]]], // Quicksilver SuperChair
  2508:[[[2469,"A Lift Line"]],[]], // A-Chair
  2509:[[[5906,"Lower Peerless"],[2419,"Crosscut"]],[[2485,"Gold King"],[2492,"Peerless"]]], // C-Chair
  2510:[[[2497,"Devil's Crotch"],[2491,"Mine Shaft"],[2433,"Rendezvous"]],[[5898,"E-Lift Line"]]], // E-Chair
  2363:[[],[[2350,"Crystal"],[2353,"Spitfire"]]], // Falcon SuperChair
 },
 // https://www.deervalley.com/-/media/deer-valley/skier-services/maps/DeerValleyWinterTrailMap2627Compressed
 deervalley:{
  139:[[[3212,"Morning Star"]],[]], // Mayflower
  140:[[[3193,"Little Reb"],[3196,"Ottobahn"]],[[3190,"Birdseye"],[6174,"Homeward Bound (Upper)"]]], // Sterling Express
  142:[[[3201,"Tycoon"],[3203,"Stein's Way"],[5847,"Road to Sultan"]],[[3211,"Grizzly"],[3201,"Tycoon"]]], // Sultan Express
  141:[[[3202,"Wizard"],[3194,"Nabob"],[3217,"Rattler"],[3191,"Keno"]],[[3191,"Keno"],[3194,"Nabob"],[3202,"Wizard"]]], // Wasatch Express
  1001:[[[5852,"All Right"]],[[5839,"Overlooked"]]], // Galena Express
  936:[[[5856,"Prospect"],[5854,"Daylight"]],[]], // Hoodoo Express
  938:[[[6152,"Lucky Find"],[5853,"Green Monster (Lower)"]],[[5847,"Road to Sultan"]]], // Keetley Express
  151:[[[3260,"Walker"],[3262,"Woodside"]],[[5567,"Centennial"],[3265,"Hillside"],[3264,"Argus"],[3263,"Dakota"]]], // Lady Morgan Express
  144:[[[3236,"Hawkeye"],[3234,"Boulder Bumps"],[3238,"Lost Boulder"],[3240,"Sidewinder"]],[[3236,"Hawkeye"],[3240,"Sidewinder"]]], // Northside Express
  145:[[],[[6184,"Ontario (Upper)"]]], // Quincy Express
  146:[[],[[3244,"Square Deal"]]], // Red Cloud
  147:[[[3223,"Bandana"],[3226,"Lucky Jack"]],[[3223,"Bandana"]]], // Ruby Express
  148:[[],[[6185,"Silver Buck (Upper)"]]], // Silver Strike Express
  149:[[[3230,"Trainer"]],[]], // Viking
  980:[[],[[5884,"Green Monster (Upper)"],[6122,"Redemption"],[6121,"Free Will"]]], // East Village Gondola
  983:[[[6115,"Straddle Bug"],[6109,"Golden Age"]],[[6107,"Clipper (Upper)"],[6109,"Golden Age"]]], // Pinyon Express
  982:[[],[[6124,"Nondescript"]]], // Revelator Express
  981:[[[6122,"Redemption"],[6171,"Crown Prince"]],[]], // Vulcan Express
  985:[[],[[6154,"Minnow"]]], // Neptune Express
  984:[[[6155,"Nettie"]],[[6155,"Nettie"]]], // Pioche Express
  150:[[[3247,"Ore Cart"],[3255,"Solace"]],[[3249,"Orion"],[3251,"Conviction"],[3252,"Domingo"],[5563,"Empire Bowl"]]], // Empire Express
  135:[[[1068,"Jordanelle"]],[[1068,"Jordanelle"]]], // Jordanelle Express Gondola
  134:[[[6172,"Deer Hollow (Lower)"],[1069,"Crescent"],[1066,"Mountaineer"],[1070,"Dynamic"]],[[1066,"Mountaineer"],[1071,"Cascade"]]], // Mountaineer Express
  131:[[[1063,"Gnat's Eye"]],[]], // Burns Express
  132:[[[1076,"Success"]],[[3179,"Solid Muldoon"]]], // Carpenter Express
  133:[[],[[3180,"Sunrise"]]], // Crown Point
  136:[[],[[1076,"Success"]]], // Homestake Express
  137:[[[1076,"Success"]],[]], // Silver Lake Express
  138:[[[1077,"Wide West"]],[[1077,"Wide West"]]], // Snowflake
  1052:[[[6429,"Hill Yeah (Lower)"],[6430,"Eclipse"]],[[6428,"Hill Yeah (Upper)"],[6433,"Olympia"],[6432,"Conflict"]]], // Hail Peak Express
 },
 // https://www.whistlerblackcomb.com/-/aemasset/digital-experience-assets-library/destination-resorts/whistler-blackcomb/mountain-operations/winter-2026-2027/20261123_WB_winter-trail_map_001.pdf
 whistler:{
  4069:[[[5760,"Yellow Brick Road"]],[]], // Blackcomb Gondola - Lower
  4070:[[],[[4122,"Springboard"],[4234,"Jersey Cream Upper"]]], // Blackcomb Gondola - Upper
  4073:[[[4190,"Village Run"]],[[5764,"Shorthorn"]]], // Excalibur Gondola - Lower
  4074:[[[5737,"Espresso"]],[[4233,"Crosscut"]]], // Excalibur Gondola - Upper
  4068:[[[4086,"Hugh's Heaven Lower"],[4090,"Panorama Lower"],[4082,"7th Avenue"]],[[4085,"Southside Green"],[4087,"Hugh's Heaven Upper"]]], // 7th Heaven Express
  4071:[[[6951,"Easy Out"],[5734,"Last Resort"]],[[6951,"Easy Out"]]], // Catskinner Express
  4072:[[[4154,"Crystal Glide"]],[[4165,"Ridge Runner Upper"],[4166,"Rock & Roll Upper"],[4155,"Crystal Road"]]], // Crystal Ridge Express
  4075:[[[5737,"Espresso"]],[[4119,"Honeycomb Upper"],[4112,"Buzz Cut"]]], // Excelerator Express
  4076:[[[4220,"Glacier Drive Lower"]],[[12116,"Rock Alley"],[4215,"Crystal Traverse"]]], // Glacier Express
  4078:[[[12124,"Jersey Cream Lower"],[5707,"Cougar Milk"]],[[4234,"Jersey Cream Upper"]]], // Jersey Cream Express
  4081:[[],[[12117,"Showcase Bowl"]]], // Showcase Quad
  4079:[[[5760,"Yellow Brick Road"]],[[5760,"Yellow Brick Road"]]], // Magic Chair
  4056:[[[4146,"Dave Murray Downhill Lower"]],[[4143,"Crossroads"]]], // Creekside Gondola
  4066:[[[4249,"Olympic Lower"]],[[4249,"Olympic Lower"]]], // Whistler Village Gondola  - Lower
  4067:[[[4211,"Olympic Upper"]],[[4212,"Whiskey Jack Upper"],[4175,"Ego Bowl Upper"]]], // Whistler Village Gondola - Upper
  4055:[[[4196,"Goat's Gully"]],[[12136,"Fisheye Upper"]]], // Big Red Express
  4057:[[[12092,"Ego Bowl Lower"],[4232,"Sidewinder"],[4182,"School Yard"]],[[4175,"Ego Bowl Upper"],[4212,"Whiskey Jack Upper"]]], // Emerald 6 Express
  4058:[[[4249,"Olympic Lower"]],[[4249,"Olympic Lower"]]], // Fitzsimmons 8 Express
  4060:[[],[[4096,"Banana Peel"]]], // Garbanzo Express
  4061:[[[4226,"Burnt Stew Trail Lower"],[4181,"Marmot"]],[[4230,"Harmony Ridge"],[4229,"Harmony Piste"]]], // Harmony 6 Express
  4063:[[[4242,"The Saddle"]],[[5681,"Mathews' Traverse"]]], // Peak Express
  4064:[[[12141,"Adagio Lower"]],[[4247,"Jeff's Ode to Joy Upper"]]], // Symphony Express
  4059:[[],[[12137,"Little Red Run Upper"]]], // Franz's Chair
  4062:[[[4210,"Fantastic"]],[[4210,"Fantastic"]]], // Olympic Chair
  4065:[[[4239,"T-Bar Run"]],[[4239,"T-Bar Run"]]], // Whistler T-Bar
 },
}
