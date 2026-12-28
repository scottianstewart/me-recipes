/**
 * One-tap changes, by recipe id.
 *   remove: catalog keys to take out
 *   add:    ingredients to put in, written like the ones in ./meals.ts, for the full recipe
 *   standard: true makes it the version everyone sees
 *   steps:  replacement text by step position, counting from 0. Blank drops the step.
 * Bottled sauce amounts are our estimate of what the homemade version makes.
 */
interface RawShortcut {
  id: string;
  label: string;
  remove: string[];
  add: string;
  steps: Record<number, string>;
  prep?: number;
  /** Already applied: the library shows the simple version. */
  standard?: boolean;
}

export const SHORTCUTS: Record<string, RawShortcut[]> = {
  "ground-turkey-and-broccoli-stir-fry": [
    {
      id: "ground-beef",
      label: "Ground beef",
      remove: ["ground-turkey"],
      add: "ground-beef 1",
      steps: {
        0: "Start the rice. Brown the beef in a large skillet over medium-high heat until no pink is left. Drain it and set it aside.",
        3: "Return the beef to the pan to warm through. Serve over the rice.",
      },
    },
  ],
  "turkey-egg-roll-bowls": [
    {
      id: "ground-beef",
      label: "Ground beef",
      remove: ["ground-turkey"],
      add: "ground-beef 1",
      steps: {
        0: "Start the rice. Brown the beef in a large skillet over medium-high heat until no pink is left, then drain the fat.",
      },
    },
  ],
  "five-ingredient-sloppy-joes": [
    {
      id: "ground-turkey",
      label: "Ground turkey",
      remove: ["ground-beef"],
      add: "ground-turkey 1",
      steps: {
        0: "Brown the turkey in a large skillet over medium heat, breaking it up, until it reaches 165°F.",
      },
    },
  ],
  "ground-beef-quesadillas": [
    {
      id: "ground-turkey",
      label: "Ground turkey",
      remove: ["ground-beef"],
      add: "ground-turkey 1",
      steps: {
        0: "Brown the turkey in a large skillet until it reaches 165°F, then set it aside.",
        1: "Soften the onion in the oil. Stir in the tomato paste, spinach and chili powder until the spinach wilts, then return the turkey.",
        2: "Fill half of each tortilla with cheese, turkey and more cheese, and fold it over.",
      },
    },
  ],
  "teriyaki-chicken-rice-and-broccoli": [
    {
      id: "bottled-teriyaki",
      standard: true,
      label: "Bottled teriyaki sauce",
      remove: ["soy", "brown-sugar", "vinegar", "sesame-oil", "cornstarch", "hot-sauce", "garlic", "ginger"],
      add: "teriyaki 0.5",
      steps: {
        1: "",
        4: "Pour in the teriyaki sauce and let it bubble for about 2 minutes, until it coats the chicken. Serve over rice with the broccoli and green onions.",
      },
    },
    {
      id: "white-rice",
      standard: true,
      label: "White rice",
      remove: ["brown-rice"],
      add: "rice 1.25 (our amount)",
      steps: { 0: "Start the rice first, in the rice cooker or on the stove." },
    },
  ],
  "rice-cooker-teriyaki-shrimp-and-rice": [
    {
      id: "bottled-teriyaki",
      standard: true,
      label: "Bottled teriyaki sauce",
      remove: ["soy", "brown-sugar"],
      add: "teriyaki 0.33",
      steps: { 2: "Pour the teriyaki sauce over the top and fold it through." },
    },
  ],
  "penne-alla-vodka": [
    {
      id: "jarred-vodka-sauce",
      standard: true,
      label: "Jarred vodka sauce",
      remove: ["whole-tomato", "tomato-paste", "cream", "vodka", "onion", "garlic", "oil", "flakes", "salt"],
      add: "vodka-sauce 3",
      steps: {
        0: "",
        1: "",
        2: "Warm the vodka sauce in a large pan over medium-low heat.",
        4: "Toss the penne and parmesan into the sauce and loosen with pasta water. Scatter with parsley.",
      },
    },
  ],
  "baked-ziti": [
    {
      id: "jarred-marinara",
      standard: true,
      label: "Jarred marinara",
      remove: ["crushed-tomato", "tomato-paste", "italian"],
      add: "marinara 3",
      steps: { 0: "Brown the sausage, then soften the onion in the same pan. Stir in the marinara and keep it warm on low." },
    },
  ],
  "easy-homemade-lasagna": [
    {
      id: "jarred-marinara",
      label: "Jarred marinara",
      remove: ["crushed-tomato", "tomato-paste", "italian"],
      add: "marinara 3",
      steps: { 0: "Brown the sausage and soften the onion with it. Stir in the marinara and keep it warm on low." },
    },
  ],
  "baked-spaghetti-casserole": [
    {
      id: "jarred-marinara",
      label: "Jarred marinara",
      remove: ["crushed-tomato", "tomato-paste", "italian"],
      add: "marinara 3",
      steps: { 0: "Brown the sausage in the oil, then cook the onion and garlic with it until soft. Stir in the marinara and warm it through." },
    },
  ],
  "chicken-alfredo-bake": [
    {
      id: "jarred-alfredo",
      label: "Jarred alfredo sauce",
      remove: ["cream", "garlic", "italian-cheese", "butter"],
      add: "alfredo 3; italian-cheese 2; butter 2",
      steps: {
        1: "Toast the breadcrumbs in the butter with a pinch of each seasoning.",
        2: "Warm the alfredo sauce in the chicken pan and stir in the last of the seasonings.",
      },
    },
  ],
  "sheet-pan-pizza-with-pepperoni-and-hot-honey": [
    {
      id: "bought-dough",
      label: "Store-bought dough",
      remove: ["flour", "yeast"],
      add: "pizza-dough 2",
      prep: 45,
      steps: {
        0: "Take the dough out of the fridge so it can warm up while you get everything ready.",
      },
    },
  ],
};
