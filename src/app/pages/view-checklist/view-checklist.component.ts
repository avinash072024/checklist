import { Component, ElementRef, inject, OnDestroy, OnInit, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ListService } from '../../services/list/list.service';
import { SocketService } from '../../services/socket/socket.service';
import { FormsModule } from '@angular/forms';
import { SessionService } from '../../services/session/session.service';
import { ToastrService } from 'ngx-toastr';
import { CommonModule } from '@angular/common';
import { CapitalizeFirstDirective } from '../../directives/capitalize-first.directive';
import { BackButtonComponent } from "../../components/back-button/back-button.component";
import { Subscription, take } from 'rxjs';
import { NotFoundCardComponent } from '../../components/not-found-card/not-found-card.component';
import { NgxSpinnerService } from 'ngx-spinner';
declare var $: any;
import { CdkDragDrop, moveItemInArray, DragDropModule } from '@angular/cdk/drag-drop';
import { CommonTopSectionComponent } from "../../components/common-top-section/common-top-section.component";

@Component({
  selector: 'app-view-checklist',
  imports: [FormsModule, CommonModule, CapitalizeFirstDirective, BackButtonComponent, NotFoundCardComponent, DragDropModule, CommonTopSectionComponent],
  templateUrl: './view-checklist.component.html',
  styleUrl: './view-checklist.component.scss'
})
export class ViewChecklistComponent implements OnInit, OnDestroy {
  itemTextInput = viewChild<ElementRef<HTMLInputElement>>('itemInputBox');

  checkListId!: any;
  checklistDetails: any;
  listName = '';
  newItemName = '';
  deleteDetails: any;
  heading: string = 'View Checklist';
  subHeading!: string;

  isDownloading = false;
  isSubmitting = signal(false);
  shareDetails: any;
  users: any[] = [];
  selectedUserIds: string[] = [];
  isLoadingUsers = false;
  shareUsersError: string | null = null;
  isSavingShare = false;
  currentUserId: string | null = null;

  listService = inject(ListService);
  socketService = inject(SocketService);
  sessionService = inject(SessionService);
  toastr = inject(ToastrService);
  spinner = inject(NgxSpinnerService);

  private socketSub!: Subscription;

  constructor(private route: ActivatedRoute) {
    this.checkListId = this.route.snapshot.paramMap.get('id');
  }

  ngOnInit(): void {
    this.sessionService.currentUser$.pipe(take(1)).subscribe((user) => {
      this.currentUserId = user?.id || user?.userId || null;
    });

    this.getChecklistById(this.checkListId, true);

    // Listen to real-time events and update if this checklist or item was modified
    this.socketSub = this.socketService.onChecklistChange().subscribe((data) => {
      if (!data.checklistId || data.checklistId === this.checkListId) {
        this.getChecklistById(this.checkListId, false);
      }
    });
  }

  addListItem(): void {
    const itemText = this.newItemName.trim();
    // if (!itemText) return;
    if (!itemText) {
      this.toastr.error('Please enter item name');
      return;
    }

    this.isSubmitting.set(true);
    this.listService.addItemToChecklist(this.checkListId, itemText).subscribe({
      next: (res: any) => {
        if (res?.success) {
          this.toastr.success(res?.message);
          this.newItemName = '';
          this.itemTextInput()?.nativeElement.focus();
          this.isSubmitting.set(false);
        } else {
          this.toastr.error(res?.message);
          this.itemTextInput()?.nativeElement.focus();
          this.isSubmitting.set(false);
        }
      },
      error: (err: any) => {
        this.toastr.error(err?.error?.message || err?.message);
        this.itemTextInput()?.nativeElement.focus();
        this.isSubmitting.set(false);
      }
    });
  }

  getChecklistById(checklistId: string, showSpinner: boolean): void {
    if (showSpinner) {
      this.spinner.show();
    }

    this.listService.getChecklistById(checklistId).subscribe({
      next: (res: any) => {
        if (res?.success) {
          this.checklistDetails = res?.data || [];
          this.heading = this.checklistDetails?.isPrivate ? `View Checklist (Private)` : `View Checklist`;
          this.subHeading = this.checklistDetails?.isFreeze ? `The checklist is closed, now you can't modify the list.` : 'You can add items here until the list is close.';
          this.spinner.hide();
        } else {
          this.spinner.hide();
        }
      },
      error: (err) => {
        this.checklistDetails = [];
        this.spinner.hide();
        this.toastr.error(err?.error?.message || 'Something went wrong.');
      }
    });
  }

  deleteItem(itemId: string): void {
    this.listService.deleteChecklistItem(this.checkListId, itemId).subscribe({
      next: (res: any) => {
        if (res?.success) {
          this.toastr.success(res?.message);
        } else {
          this.toastr.error(res?.message);
        }
      },
      error: (err) => {
        this.toastr.error(err?.message);
      }
    });
  }

  // Cleans one pasted line: removes bullets, numbering ("1.", "2)") and checkbox markers ("[ ]", "[x]")
  private cleanPastedLine(line: string): string {
    return line
      .replace(/^\s*[-*•●▪◦‣☐☑✓✔□]+\s*/, '')
      .replace(/^\s*\[[ xX]?\]\s*/, '')
      .replace(/^\s*\d+[.)]\s+/, '')
      .trim();
  }

  private capitalizeFirst(text: string): string {
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
  }

  private parseItems(text: string): string[] {
    return text
      .split(/\r?\n/)
      .map(line => this.capitalizeFirst(this.cleanPastedLine(line)))
      .filter(line => line.length > 0);
  }

  // Pasting several lines into the item box saves every line as its own item
  onPasteItems(event: ClipboardEvent): void {
    const pasted = event.clipboardData?.getData('text') ?? '';
    const items = this.parseItems(pasted);

    // Single line: let the browser paste normally into the input
    if (items.length <= 1) return;

    event.preventDefault();
    this.saveBulkItems(items);
  }

  private saveBulkItems(items: string[]): void {
    this.listService.addItemsToChecklist(this.checkListId, items).subscribe({
      next: (res: any) => {
        if (res?.success) {
          this.newItemName = '';
          this.toastr.success(res?.message);
          this.getChecklistById(this.checkListId, false);
        } else {
          this.toastr.error(res?.message);
        }
        this.itemTextInput()?.nativeElement.focus();
      },
      error: (err: any) => {
        this.toastr.error(err?.error?.message || err?.message);
        this.itemTextInput()?.nativeElement.focus();
      }
    });
  }

  completeListItem(itemId: string, event: Event): void {
    const checkbox = event.target as HTMLInputElement;
    const isChecked = checkbox.checked;

    this.listService.toggleItemComplete(this.checkListId, itemId, isChecked).subscribe({
      next: (res: any) => {
        if (res?.success) {
          // this.toastr.success(res?.message);
        } else {
          this.toastr.error(res?.message);
        }
      },
      error: (err: any) => {
        this.toastr.error(err?.message);
      }
    });
  }

  freezeChecklist(): void {
    this.listService.freezeChecklist(this.checkListId, true).subscribe({
      next: (res: any) => {
        if (res?.success) {
          this.closeModal();
          this.toastr.success(res?.message);
        } else {
          this.toastr.error(res?.message);
        }
      },
      error: (err: any) => {
        this.toastr.error(err?.message);
      }
    });
  }

  openModal(data: any): void {
    this.deleteDetails = data;
    $('#staticBackdrop').modal('show');
  }

  closeModal(): void {
    this.deleteDetails = null;
    $('#staticBackdrop').modal('hide');
  }

  // Add this drop handler method
  drop(event: CdkDragDrop<any[]>): void {
    if (this.checklistDetails?.isFreeze) return;

    // Locally reorder the array instantly for smooth UI feedback
    moveItemInArray(this.checklistDetails.listItems, event.previousIndex, event.currentIndex);

    // Extract the new order of IDs to send to your backend API
    const orderedIds = this.checklistDetails.listItems.map((item: any) => item._id);

    this.listService.reorderChecklistItems(this.checkListId, orderedIds).subscribe({
      next: (res: any) => {
        if (!res?.success) {
          this.toastr.error(res?.message);
          // Revert locally if failed
          moveItemInArray(this.checklistDetails.listItems, event.currentIndex, event.previousIndex);
        }
      },
      error: (err: any) => {
        this.toastr.error(err?.message);
        // Revert locally if failed
        moveItemInArray(this.checklistDetails.listItems, event.currentIndex, event.previousIndex);
      }
    });
  }

  downloadPdf(): void {
    if (!this.checkListId || this.isDownloading) return;
    this.isDownloading = true;
    const customDateTime = new Date().toLocaleString('en-IN');
    this.listService.downloadChecklistPdf(this.checkListId, customDateTime).subscribe({
      next: (blob: Blob) => {
        const url = window.URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `${this.checklistDetails?.title || 'checklist'}.pdf`;
        anchor.click();
        window.URL.revokeObjectURL(url);
        this.isDownloading = false;
        this.toastr.success('Checklist downloaded successfully');
      },
      error: () => {
        this.isDownloading = false;
        this.toastr.error('Failed to download checklist');
      }
    });
  }

  openShareModal(): void {
    this.shareDetails = this.checklistDetails;
    this.selectedUserIds = (Array.isArray(this.checklistDetails?.sharedWith) ? this.checklistDetails.sharedWith : [])
      .map((user: any) => this.getUserId(user))
      .filter((userId: string | null): userId is string => !!userId);
    this.users = [];
    this.isLoadingUsers = true;
    this.shareUsersError = null;
    $('#shareChecklistModal').modal('show');

    this.listService.getUserList().subscribe({
      next: (res: any) => {
        this.isLoadingUsers = false;
        if (res?.success && Array.isArray(res.data)) {
          this.users = res.data.filter((user: any) =>
            user?.isVerified !== false && this.getUserId(user) !== this.currentUserId
          );
        } else {
          const errorMessage = res?.message || 'Unable to load users.';
          this.shareUsersError = errorMessage;
          this.toastr.error(errorMessage);
        }
      },
      error: (err: any) => {
        this.isLoadingUsers = false;
        const errorMessage = err?.error?.message || 'Unable to load users.';
        this.shareUsersError = errorMessage;
        this.toastr.error(errorMessage);
      }
    });
  }

  getUserId(user: any): string | null {
    const userId = typeof user === 'string' ? user : user?._id || user?.id;
    return userId ? userId.toString() : null;
  }

  onRecipientChange(event: Event, user: any): void {
    const userId = this.getUserId(user);
    if (!userId) return;

    const checked = (event.target as HTMLInputElement).checked;
    this.selectedUserIds = checked
      ? [...new Set([...this.selectedUserIds, userId])]
      : this.selectedUserIds.filter((selectedId) => selectedId !== userId);
  }

  saveSharing(): void {
    const checklistId = this.shareDetails?._id;
    if (!checklistId || this.isSavingShare) return;

    this.isSavingShare = true;
    this.listService.sharePrivateChecklist(checklistId, this.selectedUserIds).subscribe({
      next: (res: any) => {
        this.isSavingShare = false;
        if (res?.success) {
          this.closeShareModal();
          this.toastr.success(res?.message || 'Checklist sharing updated successfully');
          this.getChecklistById(this.checkListId, false);
        } else {
          this.toastr.error(res?.message || 'Unable to update checklist sharing.');
        }
      },
      error: (err: any) => {
        this.isSavingShare = false;
        this.toastr.error(err?.error?.message || 'Unable to update checklist sharing.');
      }
    });
  }

  closeShareModal(): void {
    this.shareDetails = null;
    this.selectedUserIds = [];
    this.shareUsersError = null;
    $('#shareChecklistModal').modal('hide');
  }

  ngOnDestroy(): void {
    this.socketSub?.unsubscribe();
  }
}