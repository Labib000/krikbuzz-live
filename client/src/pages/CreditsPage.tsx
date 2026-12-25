import { PlayerPhoto } from '@/components/PlayerPhoto'
import { PLAYER_PHOTOS } from '@/lib/player-photos'

const link = 'inline-block py-1 underline underline-offset-4 hover:text-foreground'

/** Most free licences ask us to name the photographer, link the licence and say what we changed. */
export function CreditsPage() {
  return (
    <main id="main" className="mx-auto grid max-w-3xl gap-8 px-4 py-8">
      <title>Credits | Krikbuzz Live</title>
      <div>
        <h1 className="font-display text-2xl font-semibold md:text-3xl">Credits</h1>
        <p className="mt-2 text-muted-foreground">
          The match is a simulation and every result in it is made up. Krikbuzz Live is a competition project. It is not connected with
          the IPL, its teams or players. Team names and logos belong to their owners.
        </p>
      </div>

      <section aria-labelledby="players">
        <h2 id="players" className="font-display text-lg font-semibold">
          Player photos
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">All from Wikimedia Commons, cropped to the face and made smaller.</p>
        <ul className="mt-3">
          {Object.entries(PLAYER_PHOTOS).map(([player, { author, licence, source }]) => (
            <li key={player} className="flex items-center gap-3 border-b py-2">
              <PlayerPhoto player={player} team="" />
              <div className="min-w-0">
                <p className="font-medium">{player}</p>
                <p className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                  <span className="py-1">{author}</span>
                  {licence.url ? (
                    <a href={licence.url} className={link}>
                      {licence.name}
                    </a>
                  ) : (
                    <span className="py-1">{licence.name}</span>
                  )}
                  <a href={source} className={link}>
                    Original<span className="sr-only"> photo of {player}</span>
                  </a>
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="other">
        <h2 id="other" className="font-display text-lg font-semibold">
          Other pictures, icons and fonts
        </h2>
        <ul className="mt-2 grid gap-1 text-sm text-muted-foreground">
          <li>Stadium: Zoshua Colah on Unsplash. Cropped, colours changed, advertising removed.</li>
          <li>Batter on the login page: Yogendra Singh on Unsplash. Cropped, made darker, colours changed.</li>
          <li>
            Avatars and sticker pictures:{' '}
            <a href="https://github.com/microsoft/fluentui-emoji" className={link}>
              Fluent Emoji
            </a>{' '}
            by Microsoft, under the MIT License. We added the words on the stickers.
          </li>
          <li>
            Icons in the admin area:{' '}
            <a href="https://fontawesome.com" className={link}>
              Font Awesome Free
            </a>
            , under{' '}
            <a href="https://creativecommons.org/licenses/by/4.0/" className={link}>
              CC BY 4.0
            </a>
            .
          </li>
          <li>Fonts: Poppins and Open Sans, under the SIL Open Font License.</li>
        </ul>
      </section>
    </main>
  )
}
