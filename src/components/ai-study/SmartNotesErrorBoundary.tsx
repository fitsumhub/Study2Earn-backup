import { AlertTriangle, FileText, RotateCcw } from "lucide-react";
import React from "react";
import { Button } from "@/components/ui/button";

interface SmartNotesErrorBoundaryProps {
  children: React.ReactNode;
  onRetry?: () => void;
  onOpenPasteNotes?: () => void;
}

interface SmartNotesErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/** Keeps malformed saved/generated notes from crashing the entire AI Study workspace. */
export class SmartNotesErrorBoundary extends React.Component<
  SmartNotesErrorBoundaryProps,
  SmartNotesErrorBoundaryState
> {
  constructor(props: SmartNotesErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: unknown): SmartNotesErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : "Could not render Smart Notes.",
    };
  }

  override componentDidCatch(error: unknown) {
    console.error("[SmartNotesErrorBoundary]", error);
  }

  override render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div
        role="alert"
        className="flex flex-col items-center justify-center rounded-2xl border border-rose-500/35 bg-rose-500/8 px-6 py-10 text-center"
      >
        <AlertTriangle className="mb-2.5 size-7 text-rose-600 dark:text-rose-400" />
        <h3 className="font-serif text-lg font-bold text-foreground">
          Smart Notes ran into a display error
        </h3>
        <p className="mt-1 max-w-md text-xs text-muted-foreground">
          {this.state.message || "Some fields in this note look incomplete."}
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              this.setState({ hasError: false, message: "" });
              this.props.onRetry?.();
            }}
            className="gap-1.5 text-xs"
          >
            <RotateCcw className="size-3.5" />
            Try again
          </Button>
          {this.props.onOpenPasteNotes && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                this.setState({ hasError: false, message: "" });
                this.props.onOpenPasteNotes?.();
              }}
              className="gap-1.5 text-xs"
            >
              <FileText className="size-3.5" />
              Paste new notes
            </Button>
          )}
        </div>
      </div>
    );
  }
}
