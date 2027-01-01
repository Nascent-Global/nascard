"use client";

import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import { useConfirmStore } from "@/store/confirmStore";

export default function ConfirmDialog() {
  const isOpen = useConfirmStore((s) => s.isOpen);
  const request = useConfirmStore((s) => s.request);
  const settle = useConfirmStore((s) => s.settle);

  return (
    <Dialog
      open={isOpen}
      onClose={() => settle(false)}
      maxWidth="xs"
      fullWidth
      role="alertdialog"
      aria-describedby="confirm-message"
    >
      <DialogTitle>{request?.title}</DialogTitle>
      <DialogContent>
        <DialogContentText id="confirm-message">{request?.message}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button autoFocus onClick={() => settle(false)}>
          Cancel
        </Button>
        <Button
          variant="contained"
          color={request?.destructive ? "error" : "primary"}
          onClick={() => settle(true)}
        >
          {request?.confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
