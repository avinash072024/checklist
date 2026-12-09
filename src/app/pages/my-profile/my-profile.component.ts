import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators, AbstractControl } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { SessionService } from '../../services/session/session.service';
import { AuthService } from '../../services/auth/auth.service';
import { ValidationsService } from '../../services/validations/validations.service';
import { Constants } from '../../models/constants';
import { User } from '../../models/user.model';
import { ProfileResponse, UpdateProfilePayload } from '../../models/auth.model';
import { ToastrService } from 'ngx-toastr';
import { NgxSpinnerService } from 'ngx-spinner';
declare var $: any;

@Component({
  selector: 'app-my-profile',
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './my-profile.component.html',
  styleUrl: './my-profile.component.scss'
})
export class MyProfileComponent implements OnInit {
  sessionService = inject(SessionService);
  authService = inject(AuthService);
  validationService = inject(ValidationsService);
  fb = inject(FormBuilder);
  router = inject(Router);
  toastr = inject(ToastrService);
  spinner = inject(NgxSpinnerService);

  userDetails: User | null = null;
  editMode = signal(false);
  emailChangeForm = signal(false);
  isSubmitting = signal(false);
  isDeleting = signal(false);
  isSendingEmailOTP = signal(false);
  isChangingEmail = signal(false);
  emailOtpSent = signal(false);
  private requestedEmail: string | null = null;
  profileForm: FormGroup = this.fb.group({
    firstName: ['', [Validators.required, Validators.minLength(2)]],
    lastName: ['', [Validators.required, Validators.minLength(2)]],
    email: [{ value: '', disabled: true }, [Validators.required, Validators.email]],
    mobileNumber: ['', [Validators.required, Validators.pattern('^[0-9]{10}$')]]
  });

  emailChangeFormGroup: FormGroup = this.fb.group({
    newEmail: ['', [Validators.required, Validators.email]],
    otp: [{ value: '', disabled: true }, [Validators.required, Validators.pattern('^[0-9]{6}$')]]
  });

  deleteForm: FormGroup = this.fb.group({
    password: ['', [Validators.required]]
  });

  get firstNameControl(): AbstractControl {
    return this.profileForm.get('firstName') as AbstractControl;
  }

  get lastNameControl(): AbstractControl {
    return this.profileForm.get('lastName') as AbstractControl;
  }

  get emailControl(): AbstractControl {
    return this.profileForm.get('email') as AbstractControl;
  }

  get mobileNumberControl(): AbstractControl {
    return this.profileForm.get('mobileNumber') as AbstractControl;
  }

  get deletePasswordControl(): AbstractControl {
    return this.deleteForm.get('password') as AbstractControl;
  }

  get newEmailControl(): AbstractControl {
    return this.emailChangeFormGroup.get('newEmail') as AbstractControl;
  }

  get emailOtpControl(): AbstractControl {
    return this.emailChangeFormGroup.get('otp') as AbstractControl;
  }

  get firstName(): string {
    return this.userDetails?.firstName || this.splitName(this.userDetails?.name).firstName;
  }

  get lastName(): string {
    return this.userDetails?.lastName || this.splitName(this.userDetails?.name).lastName;
  }

  get displayName(): string {
    const value = [this.firstName, this.lastName].filter(Boolean).join(' ');
    return value || 'Unknown User';
  }

  ngOnInit(): void {
    this.spinner.show();
    this.authService.getProfile().subscribe({
      next: (res: ProfileResponse) => {
        if (res?.success && res?.data) {
          this.userDetails = res.data as User;
          this.sessionService.setCurrentUser(this.userDetails);
          this.patchForm();
          this.spinner.hide();
        } else {
          this.spinner.hide();
          this.toastr.error(res?.message || 'Failed to load profile.', 'Error');
        }
      },
      error: (err: any) => {
        this.spinner.hide();
        // this.toastr.error(err?.message);
        this.toastr.error(err?.error?.message || 'Something went wrong.', err?.statusText);
      }
    });
  }

  patchForm(): void {
    if (!this.userDetails) {
      return;
    }
    const firstName = this.userDetails.firstName || this.splitName(this.userDetails?.name).firstName;
    const lastName = this.userDetails.lastName || this.splitName(this.userDetails?.name).lastName;
    this.profileForm.patchValue({
      firstName,
      lastName,
      email: this.userDetails.email,
      mobileNumber: this.userDetails.mobileNumber?.toString() || ''
    });
  }

  splitName(fullName = ''): { firstName: string; lastName: string } {
    const parts = fullName?.trim().split(/\s+/).filter(Boolean);
    return {
      firstName: parts[0] || '',
      lastName: parts.slice(1).join(' ') || ''
    };
  }

  avatarInitials(): string {
    const firstName = this.userDetails?.firstName || this.splitName(this.userDetails?.name).firstName;
    const lastName = this.userDetails?.lastName || this.splitName(this.userDetails?.name).lastName;
    if (!firstName && !lastName) {
      return 'UU';
    }
    return [firstName, lastName]
      .filter(Boolean)
      .map(name => name.charAt(0).toUpperCase())
      .slice(0, 2)
      .join('');
  }

  formattedJoinDate(): string {
    const createdAt = this.userDetails?.createdAt;
    const iat = this.userDetails?.iat;
    if (createdAt) {
      const date = new Date(createdAt);
      if (!Number.isNaN(date.getTime())) {
        return date.toLocaleDateString(undefined, {
          year: 'numeric',
          month: 'short',
          day: 'numeric'
        });
      }
    }
    if (iat) {
      const date = new Date(iat * 1000);
      return date.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    }
    return 'Unknown';
  }

  toggleEditMode(): void {
    this.editMode.update(v => !v);
    if (this.editMode()) {
      this.patchForm();
    }
  }
  
  toggleEmailChangeForm(): void {
    if (this.isSendingEmailOTP() || this.isChangingEmail()) {
      return;
    }

    if (this.emailChangeForm()) {
      this.resetEmailChangeForm();
      this.emailChangeForm.set(false);
      return;
    }

    this.resetEmailChangeForm();
    this.emailChangeForm.set(true);
  }

  private resetEmailChangeForm(): void {
    this.emailChangeFormGroup.reset();
    this.emailOtpControl.disable();
    this.emailOtpSent.set(false);
    this.requestedEmail = null;
  }

  onNewEmailInput(): void {
    if (!this.emailOtpSent()) {
      return;
    }

    const newEmail = String(this.newEmailControl.value || '').trim().toLowerCase();
    if (this.requestedEmail && newEmail !== this.requestedEmail) {
      this.emailOtpSent.set(false);
      this.emailOtpControl.reset();
      this.emailOtpControl.disable();
      this.requestedEmail = null;
    }
  }

  sendEmailChangeOTP(): void {
    if (this.isSendingEmailOTP() || this.isChangingEmail()) {
      return;
    }

    this.newEmailControl.markAsTouched();
    this.newEmailControl.updateValueAndValidity();
    if (this.newEmailControl.invalid) {
      return;
    }

    const newEmail = String(this.newEmailControl.value).trim().toLowerCase();
    if (newEmail === this.userDetails?.email?.trim().toLowerCase()) {
      this.toastr.error('This is already your current email address.');
      return;
    }

    this.newEmailControl.setValue(newEmail);
    this.emailOtpSent.set(false);
    this.requestedEmail = null;
    this.emailOtpControl.reset();
    this.emailOtpControl.disable();
    this.isSendingEmailOTP.set(true);
    this.authService.sendChangeEmailOTP({ newEmail }).subscribe({
      next: (res) => {
        this.isSendingEmailOTP.set(false);
        if (res?.success) {
          this.requestedEmail = newEmail;
          this.emailOtpControl.enable();
          this.emailOtpSent.set(true);
          this.toastr.success(res.message || 'OTP sent to your new email address.');
        } else {
          this.toastr.error(res?.message || 'Unable to send email verification code.');
        }
      },
      error: (err: any) => {
        this.isSendingEmailOTP.set(false);
        this.toastr.error(err?.error?.message || 'Unable to send email verification code.');
      }
    });
  }

  changeEmail(): void {
    if (this.isChangingEmail()) {
      return;
    }

    if (!this.emailOtpSent()) {
      this.toastr.error('Please request an OTP before changing your email address.');
      return;
    }

    const newEmail = String(this.newEmailControl.value || '').trim().toLowerCase();
    if (!this.requestedEmail || newEmail !== this.requestedEmail) {
      this.emailOtpSent.set(false);
      this.emailOtpControl.reset();
      this.emailOtpControl.disable();
      this.requestedEmail = null;
      this.toastr.error('The email address changed. Please request a new OTP.');
      return;
    }

    if (this.emailChangeFormGroup.invalid) {
      this.emailChangeFormGroup.markAllAsTouched();
      return;
    }

    const { otp } = this.emailChangeFormGroup.getRawValue();
    this.isChangingEmail.set(true);
    this.authService.changeEmail({
      newEmail,
      otp: String(otp).trim()
    }).subscribe({
      next: (res) => {
        this.isChangingEmail.set(false);
        if (!res?.success || !res.data) {
          this.toastr.error(res?.message || 'Unable to change email address.');
          return;
        }

        if (res.token) {
          this.sessionService.setCookie(Constants.token, res.token);
        }
        this.userDetails = {
          ...this.userDetails,
          ...res.data
        } as User;
        this.sessionService.setCurrentUser(this.userDetails);
        this.patchForm();
        this.resetEmailChangeForm();
        this.emailChangeForm.set(false);
        this.toastr.success(res.message || 'Email address changed successfully.');
      },
      error: (err: any) => {
        this.isChangingEmail.set(false);
        this.toastr.error(err?.error?.message || 'Unable to change email address.');
      }
    });
  }

  onInputChange(event: any, field: string): void {
    let value = event.target.value;

    switch (field) {
      case 'firstName':
      case 'lastName':
        value = this.validationService.onlyCharacters(value);
        value = this.validationService.capitalizeFirstLetter(value);
        break;
      case 'mobileNumber':
        value = this.validationService.onlyNumbers(value);
        break;
      case 'otp':
        value = this.validationService.onlyNumbers(value).slice(0, 6);
        break;
    }

    event.target.value = value;
    const control = field === 'otp'
      ? this.emailChangeFormGroup.get('otp')
      : this.profileForm.get(field);
    control?.setValue(value, { emitEvent: false });
  }

  saveProfile(): void {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }

    const formValue = this.profileForm.getRawValue();
    const payload: UpdateProfilePayload = {
      firstName: formValue.firstName,
      lastName: formValue.lastName,
      email: formValue.email,
      mobileNumber: Number(formValue.mobileNumber)
    };

    this.isSubmitting.set(true);
    this.authService.updateProfile(payload).subscribe({
      next: res => {
        this.isSubmitting.set(false);
        if (res?.success && res?.data) {
          if (res.token) {
            this.sessionService.setCookie(Constants.token, res.token);
          }
          this.userDetails = {
            ...this.userDetails,
            ...res.data
          } as User;
          this.sessionService.setCurrentUser(this.userDetails);
          this.toastr.success('Profile updated successfully!');
          this.editMode.set(false);
          this.patchForm();
        }
      },
      error: (err: any) => {
        this.isSubmitting.set(false);
        // this.toastr.error(err?.message || 'Failed to update profile.', 'Error');
        this.toastr.error(err?.error?.message || 'Something went wrong.', err?.statusText);
      }
    });
  }

  openModal(): void {
    $('#deleteStaticBackdrop').modal('show');
  }

  closeModal(): void {
    // this.deleteDetails = null;
    this.deleteForm.reset();
    $('#deleteStaticBackdrop').modal('hide');
  }

  deleteAccount(): void {
    if (this.deleteForm.invalid) {
      this.deleteForm.markAllAsTouched();
      return;
    }

    const payload = { password: this.deleteForm.value.password };
    this.isDeleting.set(true);

    this.authService.deleteAccount(payload).subscribe({
      next: res => {
        this.isDeleting.set(false);
        if (res?.success) {
          this.toastr.success(res.message || 'Account deleted successfully');
          this.sessionService.logout();
          this.router.navigateByUrl('/login');
          this.closeModal();
        } else {
          this.toastr.error(res?.message || 'Failed to delete account', 'Error');
        }
      },
      error: (err: any) => {
        this.isDeleting.set(false);
        this.toastr.error(err?.error?.message || 'Something went wrong.', err?.statusText);
      }
    });
  }
}