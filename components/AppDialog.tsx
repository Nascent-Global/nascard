"use client";

import type { FormEvent, ReactNode } from "react";
import type { Breakpoint } from "@mui/material/styles";
import { useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import CloseIcon from "@mui/icons-material/Close";

interface AppDialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  /** Controls shown next to the close button */
  headerActions?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  maxWidth?: Breakpoint;
  /** Use for dialogs with long or wide content */
  fullScreenOnMobile?: boolean;
  /** Renders the body and actions as a form */
  onSubmit?: (e: FormEvent<HTMLFormElement>) => void;
}

export default function AppDialog({
  open,
  onClose,
  title,
  description,
  headerActions,
  actions,
  children,
  maxWidth = "sm",
  fullScreenOnMobile = false,
  onSubmit,
}: AppDialogProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

  const body = (
    <>
      <DialogContent className="flex flex-col gap-4 pt-2">{children}</DialogContent>
      {actions && <DialogActions>{actions}</DialogActions>}
    </>
  );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth={maxWidth}
      fullWidth
      fullScreen={fullScreenOnMobile && isMobile}
    >
      <div className="flex shrink-0 items-start justify-between gap-2 pt-5 pr-4 pb-2 pl-6">
        <div className="mt-1.5 min-w-0 flex-1">
          <DialogTitle className="p-0">{title}</DialogTitle>
          {description && (
            <Typography variant="body2" color="textSecondary" className="mt-1">
              {description}
            </Typography>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {headerActions}
          <IconButton aria-label="Close" onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </div>
      </div>
      {onSubmit ? (
        <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          {body}
        </form>
      ) : (
        body
      )}
    </Dialog>
  );
}
