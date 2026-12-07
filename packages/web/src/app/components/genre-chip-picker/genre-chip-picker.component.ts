import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IconComponent } from '../icon/icon.component';
import { TranslatePipe } from '../../pipes/translate.pipe';

/**
 * A list of genres as removable chips, with a field that suggests the
 * library's genres and also takes one typed that the library lacks. A genre
 * the other list holds (`blocked`) cannot be added: favour and avoid exclude
 * each other.
 */
@Component({
  selector: 'app-genre-chip-picker',
  imports: [FormsModule, IconComponent, TranslatePipe],
  templateUrl: './genre-chip-picker.component.html',
})
export class GenreChipPickerComponent {
  // Not `input.required()`: see the note in album-tile.component.ts.
  readonly value = input<string[]>([]);
  readonly options = input<string[]>([]);
  readonly blocked = input<string[]>([]);
  /** Unique per page: names the field and its suggestion list. */
  readonly pickerId = input('genres');
  readonly label = input('');

  readonly changed = output<string[]>();
  readonly draft = signal('');

  private readonly taken = computed(
    () => new Set([...this.value(), ...this.blocked()].map((g) => g.toLowerCase())),
  );
  readonly suggestions = computed(() =>
    this.options().filter((o) => !this.taken().has(o.toLowerCase())),
  );

  isBlocked(genre: string): boolean {
    return this.blocked().some((g) => g.toLowerCase() === genre.trim().toLowerCase());
  }

  add(raw: string): void {
    const genre = raw.trim();
    if (!genre || this.taken().has(genre.toLowerCase())) return;
    this.changed.emit([...this.value(), genre]);
    this.draft.set('');
  }

  remove(genre: string): void {
    this.changed.emit(this.value().filter((g) => g !== genre));
  }
}
