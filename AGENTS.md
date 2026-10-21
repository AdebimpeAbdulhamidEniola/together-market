<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Application structure
- Keep marketplace reads and member actions in browser-facing modules that use the generated Lovable Cloud client and existing database RPCs; database permissions remain enforced by RLS and the RPCs.
- Keep session state in one shared root-level provider and invalidate marketplace queries when identity changes, so all pages and group actions reflect the current account.
