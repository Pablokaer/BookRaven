import { readString, writeString } from "./storage";

/**
 * Release notes shown once after an update ("What's new"). They ship with the code, so the window
 * appears the first time the new code runs: on the web after a deploy, in the Android app after
 * its silent live update.
 *
 * Every user-visible change adds a note at the TOP (newest first) with a new, unique id. Write for
 * readers, not developers: what they can do now, in a few short items.
 */

export type ReleaseNote = {
  /** Unique and never reused (e.g. "2026-10-15-bookmarks"). */
  id: string;
  /** YYYY-MM-DD */
  date: string;
  title: string;
  items: string[];
  /** Only administrators see it (changes to the Admin page). */
  admin?: true;
};

export const RELEASE_NOTES: ReleaseNote[] = [
  {
    id: "2026-12-02-activation",
    date: "2026-12-02",
    admin: true,
    title: "See where new readers get stuck",
    items: [
      "Admin → Activation shows, for each week's new accounts, how many came back, opened the file picker, picked a file, uploaded a book, opened one and read for 10 minutes, on the web or in the Android app.",
      "It also lists why uploads failed in the last 30 days, and the new accounts that tried to upload and still have no book, with the last thing they did.",
    ],
  },
  {
    id: "2026-11-24-multiple-accounts",
    date: "2026-11-24",
    admin: true,
    title: "Fewer accounts per person",
    items: [
      "Sign-up now refuses another address of an existing account's inbox (a Gmail address with dots or a +tag), and more than 3 new accounts from one network in a day.",
      "Admin → Accounts marks accounts linked to others by inbox or network, and each account's page lists them under Possibly the same person.",
    ],
  },
  {
    id: "2026-11-17-admin-account-page",
    date: "2026-11-17",
    admin: true,
    title: "Each reader's routine, and emails to one reader",
    items: [
      "Admin → Accounts: click an account to see when in the day and the week it uses BookRaven, what it is reading, what it uploaded, its devices and the emails it got.",
      "Admin → Emails can now go to specific accounts: pick them in Who receives it, or use Send email on an account.",
      "The Upload and share email now goes out on its own one day after sign-up to accounts that haven't uploaded a book.",
    ],
  },
  {
    id: "2026-11-17-classics-pages",
    date: "2026-11-17",
    title: "Classics anyone can find",
    items: [
      "Every public-domain classic in the Public Library now has its own page that anyone can open, even without an account, at /classics. Share one with a friend, and \"Read free\" brings them straight to the book.",
      "The front page is also in Portuguese, at /pt.",
    ],
  },
  {
    id: "2026-11-16-admin-account-filters",
    date: "2026-11-16",
    admin: true,
    title: "Find accounts faster",
    items: [
      "For administrators: Admin → Accounts can now be filtered by number of books, by whether the account was ever active and by when it was last active, and sorted by most recently active or most books.",
    ],
  },
  {
    id: "2026-11-16-admin-last-active",
    date: "2026-11-16",
    admin: true,
    title: "When each account was last active",
    items: [
      "For administrators: Admin → Accounts now shows when each account last used BookRaven, on the web, the Android app, KOReader or an OPDS reader.",
    ],
  },
  {
    id: "2026-11-16-email-automations",
    date: "2026-11-16",
    admin: true,
    title: "Automatic emails for administrators",
    items: [
      "For administrators: Admin → Emails → Automations sends emails on its own, like a nudge back to a book left halfway or a note after a long absence. Each one is turned on separately, with its own text and preview.",
    ],
  },
  {
    id: "2026-11-16-email-preferences",
    date: "2026-11-16",
    title: "Your choice of emails",
    items: [
      "Now and then BookRaven may email you news, new classics in the Public Library or a nudge back to the book you left halfway.",
      "Don't want them? Turn them off in Profile → News and reading reminders, or with the unsubscribe link in any of them. Emails about your account always arrive.",
      "The welcome and password-reset emails have a new look too, in BookRaven's midnight and gold.",
    ],
  },
  {
    id: "2026-11-11-centered-admin-cards",
    date: "2026-11-11",
    admin: true,
    title: "Tidier admin numbers",
    items: [
      "For administrators: the numbers at the top of the Admin page (accounts, books, storage, public books, open requests) are now centred in their cards.",
    ],
  },
  {
    id: "2026-11-11-upgrade-above-storage",
    date: "2026-11-11",
    title: "Tidier menu and profile",
    items: [
      "In the side menu, the Upgrade storage button now sits right above the storage meter.",
      "In Profile, the Your reading numbers (books, in progress, finished…) are now centred in their cards.",
    ],
  },
  {
    id: "2026-11-11-centered-stat-cards",
    date: "2026-11-11",
    title: "Tidier library numbers",
    items: [
      "On the library's home, the Books, Reading, Shared and Favorites cards now show their icon and number centred.",
    ],
  },
  {
    id: "2026-11-11-welcome-tour-phone-buttons",
    date: "2026-11-11",
    title: "A neater welcome on phones",
    items: [
      "On phones, the last step of the welcome tour now shows Upload a book across the width, with Back and Explore lined up beneath it.",
    ],
  },
  {
    id: "2026-11-11-upload-first",
    date: "2026-11-11",
    title: "Uploading, front and centre",
    items: [
      "On phones and in the Android app, the menu now opens with an Upload Book button at the top.",
      "In the top bar, the upload button comes first, before Upgrade.",
    ],
  },
  {
    id: "2026-11-10-welcome-tour",
    date: "2026-11-10",
    title: "A warm welcome for new readers",
    items: [
      "New accounts now get a short tour on their first visit: how to upload books, how your place follows you to every device, and how to share a book with just a link.",
    ],
  },
  {
    id: "2026-11-07-profile-phone-fields",
    date: "2026-11-07",
    title: "Tidier profile on phones",
    items: [
      "In Profile → Other apps, the username and password to type in KOReader now fit the screen on phones, with long email addresses wrapping instead of running off the edge.",
    ],
  },
  {
    id: "2026-11-07-upgrade-button",
    date: "2026-11-07",
    title: "Upgrade in one click",
    items: [
      "On the free storage, an Upgrade button next to Upload Book and under the storage meter takes you straight to the storage plans.",
    ],
  },
  {
    id: "2026-11-06-delete-account",
    date: "2026-11-07",
    title: "Your account, your choice",
    items: [
      "You can now delete your account, with all your books, notes and reading history, from Profile → Delete account.",
      "The privacy policy is linked from the sign-in screen and your profile: it explains what BookRaven keeps and why.",
    ],
  },
  {
    id: "2026-10-29-koreader-cover-art",
    date: "2026-11-07",
    title: "Plain covers in CyberUI",
    items: [
      "In the Kindle plugin's CyberUI, System → Covers → Theme art can now be turned off: every cover shows as it is, without ASCII art or the cut frame, so books are easier to tell apart.",
    ],
  },
  {
    id: "2026-11-07-new-logo",
    date: "2026-11-07",
    title: "A new look for the raven",
    items: [
      "BookRaven has a new logo: an engraved raven perched on an open book, in ivory and gold.",
      "The app icon, the browser tab icon and the preview shown when you share a link to BookRaven use it too.",
    ],
  },
  {
    id: "2026-11-07-storage-plans",
    date: "2026-11-07",
    title: "More room for your books",
    items: [
      "Need more than the free space? Storage plans of 2, 5 or 10 GB are now in Profile → Storage plans, monthly or yearly.",
      "Change or cancel any time; your books stay with you either way.",
    ],
  },
  {
    id: "2026-11-06-not-found",
    date: "2026-11-06",
    title: "Clearer broken links",
    items: [
      "A mistyped or broken address now shows a \"Not found\" page with a link home, instead of quietly opening the library.",
    ],
  },
  {
    id: "2026-11-03-bot-protection",
    date: "2026-11-03",
    title: "Fewer fake accounts",
    items: [
      "Creating an account or asking for a password reset may now include a quick \"not a robot\" check; most of the time you will not even see it.",
      "Temporary email addresses (such as mailinator) can no longer be used to sign up.",
    ],
  },
  {
    id: "2026-10-28-koreader-cyberui",
    date: "2026-10-28",
    title: "CyberUI for your Kindle",
    items: [
      "The KOReader plugin's Cyberdeck theme now has its own cyberpunk library, CyberUI: a home with your streak and the book you are reading, a library with filters and ASCII-art covers, collections, reading telemetry and device diagnostics.",
      "Long-press a book for its dossier: synopsis, highlights, collections, and rename, move or delete.",
      "Pick a colour scheme and a light or dark mode in System; colour screens show the colours, other Kindles use greys tuned for e-ink.",
      "Update the plugin from Profile → Other apps, then choose Settings → BookRaven → Theme → Cyberdeck.",
    ],
  },
  {
    id: "2026-10-28-virus-check",
    date: "2026-10-28",
    title: "Virus check",
    items: [
      "Uploaded files are now checked for viruses; a file that looks malicious is refused and never reaches your library.",
      "If the check is briefly unavailable, the upload is refused with a message: try again in a minute.",
    ],
  },
  {
    id: "2026-10-28-storage-limits",
    date: "2026-10-28",
    title: "Storage limits",
    items: [
      "Each account can keep up to 800 MB of books; the storage meter in the side menu shows how much you use.",
      "Files must be smaller than 100 MB: bigger ones are refused before they are sent.",
    ],
  },
  {
    id: "2026-10-23-koreader-folder-shelves",
    date: "2026-10-23",
    title: "Folder shelves in KOReader",
    items: [
      "In the BookRaven plugin for KOReader, any folder on your e-reader can become a shelf on the home screen: tap + Add shelf, then long-press the folder.",
      "A folder shelf opens a gallery of its books with their covers. Download the updated plugin from Profile → Other apps.",
    ],
  },
  {
    id: "2026-10-23-koreader-plugin-home",
    date: "2026-10-23",
    title: "A new BookRaven plugin for KOReader",
    items: [
      "Your BookRaven library can be KOReader's start screen: continue reading, your shelves and the newest books, with covers.",
      "The catalog shows books as cards with their covers, and KOReader can take on BookRaven's look.",
      "Setting up the catalog and progress sync is one step: Settings → BookRaven → Set up BookRaven account. Download the new plugin from Profile → Other apps.",
    ],
  },
  {
    id: "2026-10-23-kindle",
    date: "2026-10-23",
    title: "Better on Kindle and KOReader",
    items: [
      "The KOReader catalog shows what you're reading now and what you've finished, and each book shows how far you are, on which device, and its description.",
      "Books downloaded from the catalog are saved as \"Author - Title\", with their series and publisher for books you upload from now on.",
      "Covers in the catalog load faster on e-ink screens: small grayscale thumbnails, with the full cover when you open a book.",
      "RAR, 7z and TAR comics can be downloaded as CBZ, which KOReader opens best.",
      "The Public Library in the catalog has sections: most popular, recently added, one per theme, and all books.",
      "Ebooks read in KOReader and in BookRaven now open at the exact same spot, not just the same percentage, in both directions.",
      "Setting up KOReader on a Kindle is easier: Profile → Other apps shows every step with the exact values to type, and new app passwords are short words you can type on an e-ink keyboard.",
      "New BookRaven plugin for KOReader (Profile → Other apps): your highlights, notes and bookmarks now sync between your e-reader and BookRaven, both ways, in EPUBs and PDFs.",
      "Send to Kindle: choose it in a book's menu and the plugin downloads the book to your e-readers, into a BookRaven folder. The KOReader catalog lists them too, under \"Sent to this device\".",
    ],
  },
  {
    id: "2026-10-22-privacy-and-positions",
    date: "2026-10-22",
    title: "Fixes",
    items: [
      "Signing out now also removes your library list from this device.",
      "Books imported as already read, and PDFs or comics last read in KOReader, now open on the right page.",
    ],
  },
  {
    id: "2026-10-17-offline-and-storage",
    date: "2026-10-17",
    title: "Better offline, lighter on your device",
    items: [
      "The Android app now opens without a connection, with your library, collections, covers, highlights and book pages, and catches up when you're back online.",
      "Save for offline now downloads only the parts of a book you don't have yet, and small books you open on Wi-Fi finish downloading by themselves.",
      "Your profile shows how much space BookRaven uses on this device, with a button to clear downloaded books. When space runs short, the books you read longest ago make room; books saved for offline stay.",
      "Books you delete on another device are removed from this one too, and new covers and app updates are smaller.",
    ],
  },
  {
    id: "2026-10-17-smoother-library",
    date: "2026-10-17",
    title: "Smoother on phones",
    items: [
      "Scrolling a big library is smoother: the book cards' labels and buttons no longer blur what is behind them, and the paper texture is a light image instead of being drawn on the fly.",
      "The app starts with a little less to download, and the sign-in picture is sized for your screen.",
    ],
  },
  {
    id: "2026-10-17-lighter-look",
    date: "2026-10-17",
    title: "The new look, lighter",
    items: [
      "Scrolling the library and opening the menu are smoother on phones: the paper texture is drawn more simply, and no longer behind the reader.",
      "The front page shows its title and picture right away instead of waiting to fade in, and the titles no longer jump when their font arrives.",
      "The welcome panel downloads a much smaller picture, and the app no longer downloads the front page when you are signed in.",
    ],
  },
  {
    id: "2026-10-16-illustrated-look",
    date: "2026-10-16",
    title: "A new look",
    items: [
      "BookRaven now looks like an illustrated book: midnight blue and parchment, gold details and classic serif titles, on every page.",
      "The front page and the sign-in screen are illustrated with Gustave Doré's engravings for The Raven.",
      "Empty pages, the welcome panel and books without a cover have their own engraved and cloth-bound designs.",
      "A bookshelf on the front page opens each section of the Public Library once you sign in.",
    ],
  },
  {
    id: "2026-10-16-reader-memory",
    date: "2026-10-16",
    title: "Lighter on long books",
    items: [
      "Long comics and PDFs use less memory: pages far from the one you are reading let go of their pictures and load again when you come back, so reading stays smooth on phones.",
      "Searching a PDF reads a few pages at a time, so results come sooner.",
    ],
  },
  {
    id: "2026-10-16-faster-sync",
    date: "2026-10-16",
    title: "Quicker on bad connections",
    items: [
      "On a very slow connection the app opens from its saved copy after a few seconds instead of waiting for the network.",
      "Live sync comes back as soon as your device is online again, and catches up on anything that changed while you were offline.",
      "The library and the Public Library download less: book descriptions load on the book's page, and the public catalog is shared by the pages that show it.",
    ],
  },
  {
    id: "2026-10-16-landing-phones",
    date: "2026-10-16",
    title: "The front page on phones",
    items: ["On phones and tablets, the front page's headlines, buttons and footer are now centered, so it reads more evenly on a small screen."],
  },
  {
    id: "2026-10-16-small-fixes",
    date: "2026-10-16",
    title: "Small fixes",
    items: [
      "Exporting your highlights as Markdown now works in the Android app too: the file is saved in Documents/BookRaven.",
      "Copy buttons say “Copied” only once the text is really copied, and go back to “Copy” after two seconds.",
      "Going quickly from one book or club to another never shows the previous one by mistake.",
      "Book club actions (new invite link, delete, leave, remove a member) now tell you when they don’t work.",
    ],
  },
  {
    id: "2026-10-16-word-dictionary",
    date: "2026-10-16",
    title: "A dictionary that knows the language",
    items: [
      "Select a single word and tap Dictionary: it tells you which language the word is in and translates it into the language you choose.",
      "Works with English, Spanish, Portuguese, French and Italian, even for a foreign word in the middle of a book.",
      "If a word exists in more than one language, tap one under Also in to see its meaning there.",
      "Definitions from Wiktionary are shown below the translation.",
      "Translate now recognizes the language of the passage you select, so a quote in another language than the book's is translated too.",
    ],
  },
  {
    id: "2026-10-16-lighter-app",
    date: "2026-10-16",
    title: "A lighter, smoother library",
    items: [
      "The app downloads about a fifth less before showing your library. Other pages load quietly in the background, so they still open instantly.",
      "Uploading books, syncing your place from another device and marking favorites no longer redraw every book on the page, so big libraries stay smooth.",
      "Long libraries scroll more smoothly: books off screen aren't drawn until you get to them.",
      "On the web, updates download less: the parts of the app that rarely change stay saved in your browser.",
    ],
  },
  {
    id: "2026-10-16-landing-page",
    date: "2026-10-16",
    title: "A front page for BookRaven",
    items: [
      "People who aren't signed in now see what BookRaven does before signing in or creating an account, so it's easier to invite friends.",
      "Signing in and creating an account have their own addresses: /login and /signup.",
      "When you sign out you land on the sign-in screen, as before.",
    ],
  },
  {
    id: "2026-10-16-quick-wins",
    date: "2026-10-16",
    title: "Snappier app, safer sign-out",
    items: [
      "The app and the sign-in page start faster: the logo images are now a much smaller download.",
      "Changing the font size, contrast or other reading settings redraws an ebook's page once instead of several times, so the reader reacts more smoothly.",
      "The Public Library loads faster.",
      "Signing out on a shared device now also removes your downloaded books, handwriting and any changes not yet sent, after giving them a moment to reach the server, so the next person never sees them.",
    ],
  },
  {
    id: "2026-10-16-range-loading",
    date: "2026-10-16",
    title: "Books open much faster",
    items: [
      "Books are downloaded the way videos stream: only the pages around the one you are reading, with the next ones loading in the background.",
      "A big PDF, EPUB or comic opens after downloading a small part of it, and pages you already read open again without downloading anything.",
      "CBR, CB7 and CBT comics no longer download and unpack the whole archive before the first page.",
      "Books you've opened before start right away from your library, even with a slow connection.",
    ],
  },
  {
    id: "2026-10-15-whats-new",
    date: "2026-10-15",
    title: "What's new, right in the app",
    items: [
      "After each update, this window tells you what changed.",
      "In the Android app, Download (in the menu) now shows the version you are running, including silent updates.",
    ],
  },
  {
    id: "2026-10-15-faster-pdfs",
    date: "2026-10-15",
    title: "Faster PDFs and handwriting",
    items: [
      "Turning pages is instant: the next and previous pages are prepared while you read.",
      "Zooming uses much less memory on phones: only the part on screen is drawn sharp.",
      "Books with lots of handwriting open with a fraction of the data; it loads around the page you read.",
      "Searching again is immediate, and very common words no longer slow the reader (results come 200 at a time).",
      "The eraser stays smooth on pages with hundreds of strokes.",
    ],
  },
  {
    id: "2026-10-15-sync-fixes",
    date: "2026-10-15",
    title: "More reliable syncing",
    items: [
      "Bookmarks and handwriting made offline are kept and sent when you are back online, even when the server is busy.",
      "Opening a book offline shows the bookmarks and handwriting saved on the device.",
      "Changes from your other devices arrive in order.",
      "If a page is too full to save more handwriting, the reader tells you.",
    ],
  },
  {
    id: "2026-10-15-handwriting",
    date: "2026-10-15",
    title: "Write on your PDFs",
    items: [
      "Tap the pen in a PDF's top bar to write with a stylus, a mouse or a finger: pen, highlighter, eraser, undo and redo.",
      "With a stylus the line follows your pressure and a resting palm is ignored; fingers keep scrolling and zooming.",
      "Handwriting syncs to your other devices, and the Notebook shows the pages you wrote on.",
    ],
  },
  {
    id: "2026-10-15-bookmarks",
    date: "2026-10-15",
    title: "Bookmarks",
    items: [
      "Save the page you are on with the bookmark button (or the B key), in PDFs, ebooks and comics.",
      "Find, rename and remove them in the reader's Notebook and on the book's page.",
    ],
  },
  {
    id: "2026-10-15-pdf-zoom",
    date: "2026-10-15",
    title: "Zoom and margins in PDFs",
    items: [
      "Pinch, double-tap or Ctrl + scroll to zoom up to 4×.",
      "Set the space around the page, or crop white margins, in the reader's display settings (Aa).",
    ],
  },
];

/** On a first visit (nothing seen yet), notes this many days older than the newest are left out. */
const FIRST_VISIT_DAYS = 14;
/** The window shows at most this many notes. */
export const MAX_SHOWN = 6;

/**
 * The notes to show, newest first, given the id of the newest one already seen (null: none yet).
 * Notes for administrators are left out for everyone else (`lastSeen` may still be one of them).
 */
export function unseenNotes(notes: ReleaseNote[], lastSeen: string | null, isAdmin = false): ReleaseNote[] {
  if (!notes.length || lastSeen === notes[0]!.id) return [];
  const forReader = (list: ReleaseNote[]) => (isAdmin ? list : list.filter((n) => !n.admin)).slice(0, MAX_SHOWN);
  const seenAt = lastSeen ? notes.findIndex((n) => n.id === lastSeen) : -1;
  if (seenAt > 0) return forReader(notes.slice(0, seenAt));
  // First visit (or the seen note was removed): only the recent ones.
  const newest = Date.parse(notes[0]!.date);
  return forReader(notes.filter((n) => newest - Date.parse(n.date) <= FIRST_VISIT_DAYS * 86_400_000));
}

const KEY = "readsync.whatsNewSeen";

export const lastSeenNote = () => readString(KEY);

/** Remembers that everything up to the newest note was shown (storage blocked: it may show again next time). */
export function markNotesSeen(notes: ReleaseNote[] = RELEASE_NOTES) {
  if (notes[0]) writeString(KEY, notes[0].id);
}
