import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ListService } from './list.service';
import { environment } from '../../../environments/environment';

describe('ListService', () => {
  let service: ListService;
  let httpTestingController: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(ListService);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should patch a checklist privacy setting', () => {
    service.updateChecklistPrivacy('checklist-id', true).subscribe();

    const request = httpTestingController.expectOne(
      `${environment.apiUrl}/checklists/checklist-id/privacy`
    );

    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ isPrivate: true });
    request.flush({ success: true });
  });
});
