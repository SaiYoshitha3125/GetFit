from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.exercise import Exercise

# 42 curated exercises spanning all major muscle groups and equipment types.
EXERCISES_DATA: list[dict] = [
    # --- CHEST (6) ---
    {
        "slug": "barbell-bench-press",
        "name": "Barbell Bench Press",
        "primary_muscle": "chest",
        "secondary_muscles": ["triceps", "front_delts"],
        "equipment": "barbell",
        "difficulty": "intermediate",
        "steps": [
            "Lie flat with eyes under the bar, feet planted firmly on the floor.",
            "Retract and depress your shoulder blades into the bench.",
            "Grip slightly wider than shoulder width, unrack, and position bar over mid-chest.",
            "Lower the bar under control to your lower sternum with elbows at ~45 degrees.",
            "Drive through your feet and press the bar back up to lockout.",
        ],
        "form_tips": [
            "Keep wrists stacked directly over forearms.",
            "Maintain a slight natural arch with glutes firmly on the bench.",
        ],
        "common_mistakes": [
            "Flaring elbows out to 90 degrees, stressing the shoulders.",
            "Bouncing the bar off the chest instead of pausing briefly.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "incline-dumbbell-press",
        "name": "Incline Dumbbell Press",
        "primary_muscle": "chest",
        "secondary_muscles": ["front_delts", "triceps"],
        "equipment": "dumbbell",
        "difficulty": "beginner",
        "steps": [
            "Set an adjustable bench to a 30-degree incline.",
            "Kick dumbbells up to shoulder height with palms facing forward.",
            "Brace your core and press dumbbells upward until arms are nearly locked.",
            "Lower slowly until dumbbells reach upper-chest level with a deep stretch.",
        ],
        "form_tips": [
            "A 30-degree angle targets upper chest better than 45+ degrees.",
            "Keep shoulder blades pinned back throughout the set.",
        ],
        "common_mistakes": [
            "Setting the bench too steep, turning it into a shoulder press.",
            "Clanking dumbbells together at the top and losing tension.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "push-up",
        "name": "Standard Push-Up",
        "primary_muscle": "chest",
        "secondary_muscles": ["triceps", "front_delts", "core"],
        "equipment": "bodyweight",
        "difficulty": "beginner",
        "steps": [
            "Place hands slightly wider than shoulders in a high plank position.",
            "Squeeze glutes and brace abs so your body forms a straight line.",
            "Lower your chest toward the floor with elbows angled ~45 degrees back.",
            "Press through your palms to return to full lockout.",
        ],
        "form_tips": [
            "Think of screwing your hands into the floor to stabilize shoulders.",
            "Look slightly ahead of your fingertips, not at your toes.",
        ],
        "common_mistakes": [
            "Letting hips sag toward the floor.",
            "Cutting depth short by stopping halfway down.",
        ],
        "supports_form_check": True,
    },
    {
        "slug": "cable-chest-fly",
        "name": "Standing Cable Chest Fly",
        "primary_muscle": "chest",
        "secondary_muscles": ["front_delts"],
        "equipment": "cable",
        "difficulty": "beginner",
        "steps": [
            "Set both pulleys to chest height and grab the handles.",
            "Step forward into a staggered stance with a slight lean.",
            "With a soft bend in elbows, sweep handles together in front of your chest.",
            "Squeeze for 1 second, then control the handles back until you feel a chest stretch.",
        ],
        "form_tips": [
            "Keep the elbow bend fixed—imagine hugging a large tree.",
            "Lead with your elbows, not your wrists.",
        ],
        "common_mistakes": [
            "Turning the fly into a press by bending and extending elbows.",
            "Using momentum from your torso to close the handles.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "chest-dip",
        "name": "Parallel Bar Chest Dip",
        "primary_muscle": "chest",
        "secondary_muscles": ["triceps", "front_delts"],
        "equipment": "bodyweight",
        "difficulty": "intermediate",
        "steps": [
            "Grip parallel bars and press up to support your bodyweight.",
            "Lean torso slightly forward (~20 degrees) and cross ankles behind you.",
            "Lower slowly until shoulders dip just below elbows.",
            "Press upward smoothly without shrugging shoulders.",
        ],
        "form_tips": [
            "Keep shoulders depressed away from your ears.",
            "Use an assisted dip machine or band if you cannot hit 6 clean reps.",
        ],
        "common_mistakes": [
            "Dropping too fast into the bottom and straining the front shoulder.",
            "Staying completely upright when aiming for chest emphasis.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "machine-chest-press",
        "name": "Machine Chest Press",
        "primary_muscle": "chest",
        "secondary_muscles": ["triceps", "front_delts"],
        "equipment": "machine",
        "difficulty": "beginner",
        "steps": [
            "Adjust seat height so handles align with mid-chest.",
            "Plant feet flat, retract shoulder blades, and grip handles.",
            "Press smoothly forward until arms are just shy of hard lockout.",
            "Control the return over 2–3 seconds without letting the stack slam.",
        ],
        "form_tips": [
            "Great for safely pushing close to failure without a spotter.",
            "Keep upper back glued to the pad.",
        ],
        "common_mistakes": [
            "Seat set too low, causing shoulders to shrug up.",
            "Rushing the lowering phase.",
        ],
        "supports_form_check": False,
    },
    # --- BACK (7) ---
    {
        "slug": "barbell-bent-over-row",
        "name": "Barbell Bent-Over Row",
        "primary_muscle": "back",
        "secondary_muscles": ["biceps", "rear_delts", "core"],
        "equipment": "barbell",
        "difficulty": "intermediate",
        "steps": [
            "Stand with feet hip-width apart and grip the bar just outside your knees.",
            "Hinge at the hips until your torso is ~35–45 degrees above horizontal with a flat back.",
            "Brace your core and pull the bar toward your lower ribs/navel.",
            "Pause briefly at your torso, then lower under full control.",
        ],
        "form_tips": [
            "Pull elbows back toward your hips rather than straight up.",
            "Keep neck neutral in line with your spine.",
        ],
        "common_mistakes": [
            "Rounding the lower or upper back under heavy load.",
            "Standing almost upright and jerking the bar with momentum.",
        ],
        "supports_form_check": True,
    },
    {
        "slug": "one-arm-dumbbell-row",
        "name": "One-Arm Dumbbell Row",
        "primary_muscle": "back",
        "secondary_muscles": ["biceps", "rear_delts"],
        "equipment": "dumbbell",
        "difficulty": "beginner",
        "steps": [
            "Place one hand and same-side knee on a bench, opposite foot planted wide.",
            "Hold a dumbbell in your free hand with a flat, braced back.",
            "Row the dumbbell in an arc toward your hip pocket.",
            "Lower slowly until your shoulder blade gently stretches forward.",
        ],
        "form_tips": [
            "Drive your elbow back rather than curling with your bicep.",
            "Keep hips square to the floor.",
        ],
        "common_mistakes": [
            "Twisting your torso open to heave heavier weight.",
            "Pulling straight up to the shoulder instead of toward the hip.",
        ],
        "supports_form_check": True,
    },
    {
        "slug": "pull-up",
        "name": "Overhand Pull-Up",
        "primary_muscle": "back",
        "secondary_muscles": ["biceps", "forearms", "core"],
        "equipment": "bodyweight",
        "difficulty": "intermediate",
        "steps": [
            "Grip a pull-up bar slightly wider than shoulder width, palms facing away.",
            "Hang with active shoulders (pull shoulder blades down slightly).",
            "Drive elbows down toward your ribs until your chin clears the bar.",
            "Lower smoothly to a full dead hang with control.",
        ],
        "form_tips": [
            "Squeeze glutes and point toes slightly forward to stop swinging.",
            "Initiate every rep by depressing your shoulder blades.",
        ],
        "common_mistakes": [
            "Kipping or swinging legs for momentum.",
            "Stopping halfway down instead of reaching full extension.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "lat-pulldown",
        "name": "Wide-Grip Lat Pulldown",
        "primary_muscle": "back",
        "secondary_muscles": ["biceps", "rear_delts"],
        "equipment": "cable",
        "difficulty": "beginner",
        "steps": [
            "Lock thighs securely under the knee pad and grip the bar outside shoulder width.",
            "Sit tall with a slight (~10 degree) lean back.",
            "Pull the bar down to your upper chest by driving elbows toward the floor.",
            "Control the bar back up until your arms and lats stretch fully.",
        ],
        "form_tips": [
            "Keep chest proud as the bar approaches your collarbone.",
            "Use a thumbless hook grip if forearms fatigue before lats.",
        ],
        "common_mistakes": [
            "Leaning way back and turning it into a horizontal row.",
            "Pulling the bar behind the neck.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "seated-cable-row",
        "name": "Seated Cable Row",
        "primary_muscle": "back",
        "secondary_muscles": ["biceps", "rear_delts"],
        "equipment": "cable",
        "difficulty": "beginner",
        "steps": [
            "Sit on the bench with feet braced and knees slightly bent.",
            "Grab the V-handle and sit tall with a neutral spine.",
            "Pull the handle to your lower abdomen while squeezing shoulder blades together.",
            "Extend arms slowly forward without letting your lower back round.",
        ],
        "form_tips": [
            "Pause for a full count at peak contraction.",
            "Keep shoulders down away from your ears.",
        ],
        "common_mistakes": [
            "Rocking backward and forward like a rowing machine.",
            "Shrugging shoulders up during the pull.",
        ],
        "supports_form_check": True,
    },
    {
        "slug": "chest-supported-row",
        "name": "Chest-Supported Dumbbell Row",
        "primary_muscle": "back",
        "secondary_muscles": ["rear_delts", "biceps"],
        "equipment": "dumbbell",
        "difficulty": "beginner",
        "steps": [
            "Lie chest-down on a 30-degree incline bench holding dumbbells.",
            "Let arms hang straight down with shoulder blades relaxed.",
            "Row dumbbells toward your hips while keeping your chest planted on the pad.",
            "Lower smoothly to full arm extension.",
        ],
        "form_tips": [
            "Eliminates lower-back fatigue so you can isolate upper back cleanly.",
            "Think of pulling elbows up and back.",
        ],
        "common_mistakes": [
            "Lifting your chest off the bench to cheat the weight up.",
            "Shortening the bottom stretch.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "face-pull",
        "name": "Cable Face Pull",
        "primary_muscle": "back",
        "secondary_muscles": ["rear_delts", "rotator_cuff"],
        "equipment": "cable",
        "difficulty": "beginner",
        "steps": [
            "Attach a rope at upper-chest or eye height and grip with thumbs pointing back.",
            "Step back into a stable stance with tension on the cable.",
            "Pull the rope toward your forehead while separating the ends outward.",
            "Rotate forearms back into a double-biceps pose, then return slowly.",
        ],
        "form_tips": [
            "Prioritize light weight and strict control over heavy loads.",
            "Finish with knuckles behind elbows for external rotation.",
        ],
        "common_mistakes": [
            "Using too much weight and leaning backward.",
            "Pulling elbows behind wrists so shoulders internally rotate.",
        ],
        "supports_form_check": False,
    },
    # --- LEGS / QUADS & HAMSTRINGS (8) ---
    {
        "slug": "barbell-back-squat",
        "name": "Barbell Back Squat",
        "primary_muscle": "legs",
        "secondary_muscles": ["glutes", "core", "lower_back"],
        "equipment": "barbell",
        "difficulty": "intermediate",
        "steps": [
            "Rest the bar across your upper traps, brace core, and step back.",
            "Set feet shoulder-width apart with toes turned slightly outward (15–30 deg).",
            "Inhale into your belly, break at hips and knees together, and descend until thighs reach parallel.",
            "Keep knees tracking directly over your middle toes.",
            "Drive evenly through mid-foot to stand back up to full lockout.",
        ],
        "form_tips": [
            "Keep chest proud and bar path vertical over mid-foot.",
            "Push knees gently outward on the ascent to prevent knee cave.",
        ],
        "common_mistakes": [
            "Knees collapsing inward (valgus) when driving out of the bottom.",
            "Heels lifting off the floor or excessive lower-back rounding.",
        ],
        "supports_form_check": True,
    },
    {
        "slug": "goblet-squat",
        "name": "Dumbbell Goblet Squat",
        "primary_muscle": "legs",
        "secondary_muscles": ["glutes", "core"],
        "equipment": "dumbbell",
        "difficulty": "beginner",
        "steps": [
            "Hold one dumbbell vertically against your sternum with elbows tucked down.",
            "Stand shoulder-width apart with toes turned slightly out.",
            "Squat down between your knees while keeping your torso upright.",
            "Drive through full feet to stand tall and squeeze glutes at the top.",
        ],
        "form_tips": [
            "Ideal movement for learning clean squat depth and bracing.",
            "Keep elbows brushing the inside of your knees at the bottom.",
        ],
        "common_mistakes": [
            "Letting the dumbbell pull your torso forward.",
            "Allowing knees to cave inward.",
        ],
        "supports_form_check": True,
    },
    {
        "slug": "romanian-deadlift",
        "name": "Barbell Romanian Deadlift",
        "primary_muscle": "legs",
        "secondary_muscles": ["glutes", "lower_back", "forearms"],
        "equipment": "barbell",
        "difficulty": "intermediate",
        "steps": [
            "Hold the bar at hip height with a soft (15-degree) bend in your knees.",
            "Brace your core and push hips straight backward while keeping the bar gliding along your thighs.",
            "Lower until you feel a strong hamstring stretch (usually mid-shin) without rounding your back.",
            "Drive hips forward decisively to stand tall without hyperextending.",
        ],
        "form_tips": [
            "Imagine closing a car door behind you with your hips.",
            "Keep lats engaged so the bar never drifts away from your legs.",
        ],
        "common_mistakes": [
            "Bending knees more and turning the hinge into a squat.",
            "Rounding the lower back to chase extra depth.",
        ],
        "supports_form_check": True,
    },
    {
        "slug": "conventional-deadlift",
        "name": "Conventional Barbell Deadlift",
        "primary_muscle": "legs",
        "secondary_muscles": ["back", "glutes", "core"],
        "equipment": "barbell",
        "difficulty": "advanced",
        "steps": [
            "Stand with mid-foot directly under the bar, feet hip-width apart.",
            "Hinge down, grip bar just outside shins, and bring shins lightly to the bar.",
            "Lift chest, pull slack out of the bar until lats feel tight, and brace hard.",
            "Push the floor away with your legs, then lock hips through once the bar passes knees.",
            "Hinge hips back first to return the bar under control to the floor.",
        ],
        "form_tips": [
            "Never yank the bar—build tension before it leaves the floor.",
            "Keep the bar touching your legs throughout the entire pull.",
        ],
        "common_mistakes": [
            "Hips shooting up first and rounding the lumbar spine.",
            "Overarching backward at the top lockout.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "bulgarian-split-squat",
        "name": "Bulgarian Split Squat",
        "primary_muscle": "legs",
        "secondary_muscles": ["glutes", "core"],
        "equipment": "dumbbell",
        "difficulty": "intermediate",
        "steps": [
            "Stand ~2 feet in front of a bench and rest your rear instep on the pad.",
            "Hold dumbbells at your sides with a slight forward torso lean.",
            "Lower straight down until your rear knee nearly kisses the floor.",
            "Drive through your front mid-foot to stand back up.",
        ],
        "form_tips": [
            "Keep ~80% of your weight on the front leg.",
            "Track front knee aligned over your toes.",
        ],
        "common_mistakes": [
            "Standing on a tightrope instead of hip-width, hurting balance.",
            "Pushing mostly off the back foot.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "leg-press",
        "name": "45-Degree Leg Press",
        "primary_muscle": "legs",
        "secondary_muscles": ["glutes"],
        "equipment": "machine",
        "difficulty": "beginner",
        "steps": [
            "Sit with lower back and glutes pressed flat into the pad.",
            "Place feet shoulder-width apart near the middle of the sled.",
            "Unlock safeties and lower the sled slowly until knees reach ~90 degrees.",
            "Press back up smoothly without violently locking knees.",
        ],
        "form_tips": [
            "Stop lowering the moment your lower back begins to curl off the pad.",
            "Keep knees aligned with toes throughout.",
        ],
        "common_mistakes": [
            "Letting hips lift off the seat at the bottom.",
            "Placing hands on knees to push the weight.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "walking-lunges",
        "name": "Dumbbell Walking Lunges",
        "primary_muscle": "legs",
        "secondary_muscles": ["glutes", "core"],
        "equipment": "dumbbell",
        "difficulty": "beginner",
        "steps": [
            "Hold dumbbells at your sides and stand tall.",
            "Step forward into a stride where both knees form ~90 degrees at the bottom.",
            "Lower back knee gently toward the floor while keeping torso braced.",
            "Drive through your front heel to step smoothly into the next lunge.",
        ],
        "form_tips": [
            "Keep steps hip-width apart for steady balance.",
            "Avoid slamming the back knee onto the floor.",
        ],
        "common_mistakes": [
            "Taking tiny strides that shift all load onto the front kneecap.",
            "Letting the front knee collapse inward.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "leg-curl-machine",
        "name": "Seated Leg Curl",
        "primary_muscle": "legs",
        "secondary_muscles": ["calves"],
        "equipment": "machine",
        "difficulty": "beginner",
        "steps": [
            "Align your knee joint with the machine pivot and lock the thigh pad snugly.",
            "Position the ankle pad just above your heels.",
            "Curl your heels underneath the seat, squeezing hamstrings hard.",
            "Extend slowly back to full stretch over 2–3 seconds.",
        ],
        "form_tips": [
            "Point toes slightly toward your shins (dorsiflexion) to boost hamstring engagement.",
            "Keep hips pinned to the seat.",
        ],
        "common_mistakes": [
            "Using momentum to kick the pad down.",
            "Cutting the top stretch short.",
        ],
        "supports_form_check": False,
    },
    # --- GLUTES & CALVES (4) ---
    {
        "slug": "barbell-hip-thrust",
        "name": "Barbell Hip Thrust",
        "primary_muscle": "glutes",
        "secondary_muscles": ["legs", "core"],
        "equipment": "barbell",
        "difficulty": "intermediate",
        "steps": [
            "Rest upper back (below shoulder blades) against a bench with a padded bar over your hips.",
            "Plant feet so shins are vertical at the top of the lift.",
            "Tuck chin slightly, brace core, and drive hips up until torso is parallel to the floor.",
            "Squeeze glutes hard for 1 second, then lower under control.",
        ],
        "form_tips": [
            "Keep ribs down and posterior pelvic tilt at lockout.",
            "Look forward rather than cranking your head backward.",
        ],
        "common_mistakes": [
            "Hyperextending the lower back instead of locking out with glutes.",
            "Placing feet too close (quads) or too far (hamstrings).",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "glute-bridge",
        "name": "Bodyweight Glute Bridge",
        "primary_muscle": "glutes",
        "secondary_muscles": ["legs", "core"],
        "equipment": "bodyweight",
        "difficulty": "beginner",
        "steps": [
            "Lie on your back with knees bent and feet flat hip-width apart.",
            "Brace abs and press through heels to lift hips until knees, hips, and shoulders align.",
            "Hold peak glute squeeze for 1–2 seconds.",
            "Lower slowly without resting fully between reps.",
        ],
        "form_tips": [
            "Push knees gently outward to recruit glute medius.",
            "Keep ribs knitted down so the lower back stays neutral.",
        ],
        "common_mistakes": [
            "Pushing up onto toes instead of driving through heels.",
            "Arching the lower back excessively.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "standing-calf-raise",
        "name": "Standing Calf Raise",
        "primary_muscle": "legs",
        "secondary_muscles": [],
        "equipment": "machine",
        "difficulty": "beginner",
        "steps": [
            "Place balls of your feet on the platform with heels hanging off.",
            "Lower heels slowly into a deep stretch and pause 1 second.",
            "Drive up onto the balls of your feet as high as possible.",
            "Pause briefly at the top before descending under control.",
        ],
        "form_tips": [
            "Pausing at the bottom eliminates Achilles tendon bounce.",
            "Keep knees softly locked (not hyperextended).",
        ],
        "common_mistakes": [
            "Bouncing rapidly through half-reps.",
            "Rolling weight onto the outer edges of the feet.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "leg-extension-machine",
        "name": "Machine Leg Extension",
        "primary_muscle": "legs",
        "secondary_muscles": [],
        "equipment": "machine",
        "difficulty": "beginner",
        "steps": [
            "Adjust backrest so knees align with the machine's pivot point.",
            "Rest the lower pad just above your ankles.",
            "Extend knees smoothly until legs are straight and hold 1 second.",
            "Lower slowly back to 90 degrees without letting weights slam.",
        ],
        "form_tips": [
            "Grip the side handles tightly to keep hips anchored.",
            "Control the lowering phase for quad hypertrophy.",
        ],
        "common_mistakes": [
            "Swinging the weight up explosively.",
            "Lifting glutes off the seat.",
        ],
        "supports_form_check": False,
    },
    # --- SHOULDERS (5) ---
    {
        "slug": "overhead-barbell-press",
        "name": "Standing Overhead Press",
        "primary_muscle": "shoulders",
        "secondary_muscles": ["triceps", "core"],
        "equipment": "barbell",
        "difficulty": "intermediate",
        "steps": [
            "Unrack bar at upper chest with hands just outside shoulder width.",
            "Squeeze glutes and brace abs hard to lock your ribcage down.",
            "Move chin slightly back and press bar straight overhead.",
            "Push head gently through at lockout so bar stacks over mid-foot, then lower with control.",
        ],
        "form_tips": [
            "Keep forearms vertical from the front and side views.",
            "Avoid using leg drive unless performing a push press.",
        ],
        "common_mistakes": [
            "Leaning way back and compressing the lower back.",
            "Pressing the bar out in front of your face instead of vertically.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "seated-dumbbell-shoulder-press",
        "name": "Seated Dumbbell Shoulder Press",
        "primary_muscle": "shoulders",
        "secondary_muscles": ["triceps"],
        "equipment": "dumbbell",
        "difficulty": "beginner",
        "steps": [
            "Sit on a bench set to ~80 degrees (just shy of vertical).",
            "Hold dumbbells at ear height with elbows angled ~30 degrees forward (scapular plane).",
            "Press dumbbells smoothly overhead without banging them together.",
            "Lower slowly back to ear/chin height.",
        ],
        "form_tips": [
            "Keeping elbows slightly forward protects the shoulder capsule.",
            "Plant feet firmly for stability.",
        ],
        "common_mistakes": [
            "Flaring elbows straight out to the sides.",
            "Arching lower back off the pad to heave heavy dumbbells.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "dumbbell-lateral-raise",
        "name": "Dumbbell Lateral Raise",
        "primary_muscle": "shoulders",
        "secondary_muscles": ["traps"],
        "equipment": "dumbbell",
        "difficulty": "beginner",
        "steps": [
            "Stand tall holding light dumbbells slightly in front of your thighs.",
            "With a soft bend in elbows, raise arms out to the sides slightly angled forward.",
            "Stop when arms reach shoulder height (parallel to the floor).",
            "Lower slowly over 2–3 seconds to keep tension on side delts.",
        ],
        "form_tips": [
            "Think of pushing dumbbells outward toward the walls, not straight up.",
            "Keep traps relaxed—don't shrug.",
        ],
        "common_mistakes": [
            "Swinging heavy dumbbells using hip momentum.",
            "Tilting thumbs downward ('pouring the pitcher'), which can pinch shoulders.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "rear-delt-fly",
        "name": "Incline Rear Delt Fly",
        "primary_muscle": "shoulders",
        "secondary_muscles": ["back"],
        "equipment": "dumbbell",
        "difficulty": "beginner",
        "steps": [
            "Lie chest-down on a 30-degree incline bench with light dumbbells.",
            "Raise arms out wide with palms facing down or slightly inward.",
            "Pause briefly when arms reach torso level.",
            "Lower with control without swinging.",
        ],
        "form_tips": [
            "Sweep hands wide rather than pinching shoulder blades hard together.",
            "Use lighter weights for strict rear-delt isolation.",
        ],
        "common_mistakes": [
            "Turning the movement into a heavy row.",
            "Lifting chest off the bench.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "arnold-press",
        "name": "Seated Arnold Press",
        "primary_muscle": "shoulders",
        "secondary_muscles": ["triceps"],
        "equipment": "dumbbell",
        "difficulty": "intermediate",
        "steps": [
            "Sit tall holding dumbbells in front of shoulders with palms facing you.",
            "As you press upward, smoothly rotate wrists so palms face forward at the top.",
            "Pause briefly overhead without locking elbows hard.",
            "Reverse the rotation smoothly as you lower back to start.",
        ],
        "form_tips": [
            "Keep rotation fluid and controlled throughout the press.",
            "Brace abs to keep your torso steady.",
        ],
        "common_mistakes": [
            "Rushing the rotation with jerky movements.",
            "Going heavier than your shoulders can stabilize cleanly.",
        ],
        "supports_form_check": False,
    },
    # --- BICEPS (4) ---
    {
        "slug": "barbell-bicep-curl",
        "name": "Standing Barbell Curl",
        "primary_muscle": "biceps",
        "secondary_muscles": ["forearms"],
        "equipment": "barbell",
        "difficulty": "beginner",
        "steps": [
            "Stand hip-width apart holding an EZ-bar or straight bar at shoulder width.",
            "Pin elbows gently at your sides and brace your core.",
            "Curl the bar smoothly up toward your front shoulders.",
            "Squeeze biceps briefly, then lower all the way to full extension.",
        ],
        "form_tips": [
            "Keep wrists straight rather than curling them inward.",
            "Use a 2–3 second lowering tempo.",
        ],
        "common_mistakes": [
            "Swinging hips and leaning backward to lift excess weight.",
            "Stopping short of full arm extension at the bottom.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "incline-dumbbell-curl",
        "name": "Incline Dumbbell Curl",
        "primary_muscle": "biceps",
        "secondary_muscles": ["forearms"],
        "equipment": "dumbbell",
        "difficulty": "beginner",
        "steps": [
            "Set a bench to 45–60 degrees and sit back with arms hanging straight behind your torso.",
            "Keep upper arms stationary and curl dumbbells up with palms facing upward.",
            "Squeeze at the top, then lower slowly into a full stretched position.",
        ],
        "form_tips": [
            "Trains the long head of the biceps in a loaded stretch.",
            "Keep shoulders pinned back on the pad.",
        ],
        "common_mistakes": [
            "Swinging elbows forward as you curl.",
            "Using weights too heavy to control the bottom stretch.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "hammer-curl",
        "name": "Dumbbell Hammer Curl",
        "primary_muscle": "biceps",
        "secondary_muscles": ["forearms"],
        "equipment": "dumbbell",
        "difficulty": "beginner",
        "steps": [
            "Stand tall holding dumbbells at your sides with palms facing each other (neutral grip).",
            "Keep elbows close to your ribs and curl dumbbells upward.",
            "Pause at the top, then lower smoothly under control.",
        ],
        "form_tips": [
            "Builds brachialis and forearm strength alongside biceps.",
            "Alternate arms or curl together without torso sway.",
        ],
        "common_mistakes": [
            "Swinging dumbbells across the body rapidly.",
            "Flaring elbows outward.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "cable-bicep-curl",
        "name": "Low-Pulley Cable Curl",
        "primary_muscle": "biceps",
        "secondary_muscles": ["forearms"],
        "equipment": "cable",
        "difficulty": "beginner",
        "steps": [
            "Attach a straight or EZ handle to the lowest pulley setting.",
            "Stand tall one step back with elbows locked at your sides.",
            "Curl the handle up smoothly while keeping constant cable tension.",
            "Lower slowly back to full extension.",
        ],
        "form_tips": [
            "Provides steady tension even at the very top and bottom of the rep.",
            "Keep shoulders relaxed and down.",
        ],
        "common_mistakes": [
            "Letting elbows drift forward during the curl.",
            "Letting the weight stack yank arms back down.",
        ],
        "supports_form_check": False,
    },
    # --- TRICEPS (4) ---
    {
        "slug": "cable-tricep-pushdown",
        "name": "Rope Tricep Pushdown",
        "primary_muscle": "triceps",
        "secondary_muscles": [],
        "equipment": "cable",
        "difficulty": "beginner",
        "steps": [
            "Attach a rope to a high pulley and lean forward slightly with elbows tucked to your ribs.",
            "Press the rope downward by extending your elbows completely.",
            "Spread the rope handles slightly apart at the bottom and squeeze triceps.",
            "Control the rope back up until forearms touch biceps.",
        ],
        "form_tips": [
            "Upper arms should stay glued to your sides like hinges.",
            "Keep wrists neutral throughout.",
        ],
        "common_mistakes": [
            "Flaring elbows out and using chest/shoulders to push down.",
            "Moving only through the bottom half of the range.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "overhead-cable-tricep-extension",
        "name": "Overhead Cable Tricep Extension",
        "primary_muscle": "triceps",
        "secondary_muscles": [],
        "equipment": "cable",
        "difficulty": "beginner",
        "steps": [
            "Set a rope at waist height, turn away from the stack, and step into a split stance.",
            "Hold the rope behind your head with elbows pointed forward/upward.",
            "Extend elbows smoothly forward and upward to full lockout.",
            "Lower slowly behind your head for a deep tricep stretch.",
        ],
        "form_tips": [
            "Emphasizes the long head of the triceps under stretch.",
            "Brace abs so your lower back does not arch.",
        ],
        "common_mistakes": [
            "Flaring elbows wide apart on every rep.",
            "Cutting the stretch behind the head short.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "skull-crusher",
        "name": "EZ-Bar Skull Crusher",
        "primary_muscle": "triceps",
        "secondary_muscles": [],
        "equipment": "barbell",
        "difficulty": "intermediate",
        "steps": [
            "Lie flat holding an EZ-bar overhead with arms angled slightly back toward your head.",
            "Bend elbows smoothly to lower the bar behind your forehead/crown.",
            "Keep upper arms still and extend elbows back to the starting angle.",
        ],
        "form_tips": [
            "Angling arms slightly back keeps constant tension at lockout.",
            "Use an EZ-bar for friendlier wrist and elbow alignment.",
        ],
        "common_mistakes": [
            "Lowering the bar directly onto your face instead of just past the forehead.",
            "Flaring elbows wide.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "close-grip-bench-press",
        "name": "Close-Grip Bench Press",
        "primary_muscle": "triceps",
        "secondary_muscles": ["chest", "front_delts"],
        "equipment": "barbell",
        "difficulty": "intermediate",
        "steps": [
            "Lie on a flat bench and grip the bar at shoulder width (not touching hands).",
            "Unrack and lower the bar toward your lower chest with elbows tucked close to your torso.",
            "Press firmly back to lockout focusing on tricep extension.",
        ],
        "form_tips": [
            "Shoulder-width grip loads triceps heavily without straining wrists.",
            "Keep shoulder blades retracted.",
        ],
        "common_mistakes": [
            "Gripping with hands only 2 inches apart, hurting wrists.",
            "Flaring elbows out like a wide bench press.",
        ],
        "supports_form_check": False,
    },
    # --- CORE & FULL BODY (4) ---
    {
        "slug": "forearm-plank",
        "name": "Forearm Plank",
        "primary_muscle": "core",
        "secondary_muscles": ["shoulders", "glutes"],
        "equipment": "bodyweight",
        "difficulty": "beginner",
        "steps": [
            "Place forearms on the floor with elbows directly beneath shoulders.",
            "Extend legs back, squeeze glutes, and brace abs as if preparing for a punch.",
            "Hold a straight line from ears to ankles while breathing steadily.",
        ],
        "form_tips": [
            "Pull elbows gently toward toes (without moving) for maximum core tension.",
            "Quality 30–45 second braced holds beat sloppy 3-minute holds.",
        ],
        "common_mistakes": [
            "Letting hips sag and straining the lower back.",
            "Piking hips high into the air.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "hanging-knee-raise",
        "name": "Hanging Knee Raise",
        "primary_muscle": "core",
        "secondary_muscles": ["forearms", "hip_flexors"],
        "equipment": "bodyweight",
        "difficulty": "intermediate",
        "steps": [
            "Hang from a pull-up bar with shoulders active and legs straight.",
            "Curl your pelvis upward as you raise knees toward your chest.",
            "Pause briefly at the top, then lower slowly without swinging.",
        ],
        "form_tips": [
            "Focus on curling the tailbone under—not just lifting thighs.",
            "Exhale firmly as knees rise.",
        ],
        "common_mistakes": [
            "Swinging legs wildly using momentum.",
            "Stopping at 90 degrees without curling the pelvis.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "dead-bug",
        "name": "Dead Bug",
        "primary_muscle": "core",
        "secondary_muscles": [],
        "equipment": "bodyweight",
        "difficulty": "beginner",
        "steps": [
            "Lie on your back with arms reaching to the ceiling and knees bent at 90 degrees over hips.",
            "Press your lower back gently into the floor.",
            "Slowly extend opposite arm and leg toward the floor while exhaling.",
            "Return smoothly to center and switch sides.",
        ],
        "form_tips": [
            "Stop lowering your leg the instant your lower back begins to arch off the floor.",
            "Move slowly and deliberately.",
        ],
        "common_mistakes": [
            "Holding your breath and letting ribs flare upward.",
            "Rushing limbs up and down without core tension.",
        ],
        "supports_form_check": False,
    },
    {
        "slug": "cable-woodchop",
        "name": "High-to-Low Cable Woodchop",
        "primary_muscle": "core",
        "secondary_muscles": ["shoulders"],
        "equipment": "cable",
        "difficulty": "beginner",
        "steps": [
            "Set pulley high, stand sideways to the stack, and grip handle with both hands.",
            "Keep arms mostly straight and rotate torso diagonally downward across your front hip.",
            "Pivot back foot slightly, pause at the finish, and control the return.",
        ],
        "form_tips": [
            "Generate power from your obliques and hips rather than pulling with arms.",
            "Keep ribs stacked over pelvis.",
        ],
        "common_mistakes": [
            "Bending elbows and turning it into an arm pull.",
            "Letting the cable yank your torso back quickly.",
        ],
        "supports_form_check": False,
    },
]


async def seed_exercises(db: AsyncSession) -> int:
    """Idempotently seed all 42 exercises if missing from the database."""
    result = await db.execute(select(Exercise.slug))
    existing_slugs = set(result.scalars().all())
    added = 0
    for item in EXERCISES_DATA:
        if item["slug"] in existing_slugs:
            continue
        db.add(Exercise(**item))
        added += 1
    if added:
        await db.commit()
    return added
