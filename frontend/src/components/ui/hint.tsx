import * as Tooltip from '@radix-ui/react-tooltip'
import type { ReactElement } from 'react'

export function Hint({ title, children }: { title: string; children: ReactElement }) {
  return (
    <Tooltip.Provider delayDuration={350}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content className="control-hint" side="bottom" sideOffset={6} collisionPadding={10}>
            {title}
            <Tooltip.Arrow width={12} height={6} />
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  )
}
