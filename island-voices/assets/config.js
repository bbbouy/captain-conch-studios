/* Island Voices settings.
   While SUPABASE_URL is empty the site runs in PREVIEW MODE:
   everything works on screen, but nothing (no recordings, no ID, no personal details) is sent or saved anywhere.
   Fill these in after the free Supabase project is set up (see setup/SETUP.md). */
window.IV_CONFIG = {
  SUPABASE_URL: 'https://votaihgcbbgybkfzooia.supabase.co',            // e.g. https://abcdxyz.supabase.co
  SUPABASE_ANON_KEY: 'sb_publishable_CbLQUTyrzKK57K0EkNzlhw_Hpd7lkU2',       // the "anon public" key (safe to be public; the database rules protect the data)
  TESTING: true,               // shows a 'testing, not open yet' banner until the legal review is done
  DIDIT_ENABLED: true,         // true once the Didit AI age check is connected (setup/SETUP.md step 4)
  ID_UPLOAD_ENABLED: true,     // manual ID photo upload, used when Didit is off or as a backup
  CONTACT_EMAIL: 'islandvoices@captainconchbahamas.com',
  AGREEMENT_VERSION: '0.3',
  SPEAKER_RATE: 6,             // US$ paid per hour of accepted audio, once that audio is sold (project rates of $6 to $8)
  DELETE_UNSOLD_MONTHS: 12     // unsold recordings are deleted after this many months
};
