import type { ComponentProps } from "react";
import NextLink from "next/link";

/**
 * Use this instead of `next/link`, which loads and runs the code of every page that has a link in
 * view. On a phone that holds back the page itself. `Dialogs` loads the pages later.
 */
export default function AppLink(props: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={false} {...props} />;
}
