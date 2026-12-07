import {
  applicationConfig,
  componentWrapperDecorator,
  type Meta,
  type StoryObj,
} from '@storybook/angular-vite';
import { GenreChipPickerComponent } from './genre-chip-picker.component';
import { storyProviders } from '../../../stories/support/story-providers';

const meta: Meta<GenreChipPickerComponent> = {
  title: 'Components/GenreChipPicker',
  component: GenreChipPickerComponent,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'A list of genres as removable chips. The field suggests the library’s genres and takes one typed that the library lacks; a genre the other list holds cannot be added.',
      },
    },
  },
  decorators: [
    applicationConfig({ providers: storyProviders() }),
    componentWrapperDecorator((story) => `<div style="width: 24rem">${story}</div>`),
  ],
  args: {
    pickerId: 'story-genres',
    label: 'Favour',
    value: ['Rock Nacional', 'Dub'],
    blocked: ['Metal'],
    options: ['Rock', 'Rock Nacional', 'Dub', 'Reggae', 'Metal'],
  },
};

export default meta;
type Story = StoryObj<GenreChipPickerComponent>;

/** Two genres chosen; the field offers the rest of the library's. */
export const Chosen: Story = {};

/** Nothing chosen yet. */
export const Empty: Story = { args: { value: [] } };
